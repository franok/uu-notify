import { readFileSync, writeFileSync } from 'fs';
import https from 'https';
import path from 'path';
import { EventEmitter } from 'events';
import { PassThrough } from 'stream';
import { fileURLToPath } from 'url';
import { expect } from 'chai';
import sinon from 'sinon';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.resolve(__dirname, '../config/config.json');
const testGotifyConfig = {
    url: 'https://gotify.example.test',
    token: 'test-token'
};

describe('gotifyUtils', () => {
    let gotifyUtils;
    let capturedRequests;
    let requestStub;

    before(async () => {
        const originalConfigRaw = readFileSync(configPath, 'utf8');
        try {
            const parsed = JSON.parse(originalConfigRaw);
            writeFileSync(
                configPath,
                JSON.stringify({ ...parsed, gotify: testGotifyConfig }, null, 4)
            );
            gotifyUtils = await import('../util/gotify-utils.mjs');
        } finally {
            writeFileSync(configPath, originalConfigRaw);
        }
    });

    beforeEach(() => {
        capturedRequests = [];
        requestStub = sinon.stub(https, 'request').callsFake((opts) => {
            const req = new EventEmitter();
            let rawBody = '';
            req.write = (chunk) => {
                rawBody += chunk;
                return true;
            };
            req.end = (chunk) => {
                if (chunk) {
                    rawBody += chunk;
                }
                capturedRequests.push({
                    opts,
                    body: rawBody ? JSON.parse(rawBody) : null
                });
                const res = new PassThrough();
                res.statusCode = 201;
                res.headers = { 'content-type': 'application/json' };
                req.emit('response', res);
                res.end('{}');
            };
            req.abort = () => {};
            req.setTimeout = () => {};
            return req;
        });
    });

    afterEach(() => {
        sinon.restore();
    });

    describe('notifyUpdatesAvailable', () => {
        it('notifies about available updates with expected Gotify payload', async () => {
            const softwareToUpdate = [
                {
                    name: 'uu-notify',
                    oldVersion: 'v1.3.0',
                    softwareVersion: 'v1.4.0',
                    releaseUrl: 'https://github.com/franok/uu-notify/releases/tag/v1.4.0'
                }
            ];

            gotifyUtils.notifyUpdatesAvailable(softwareToUpdate);
            await new Promise((resolve) => setImmediate(resolve));

            expect(requestStub.calledOnce).to.equal(true);
            expect(capturedRequests).to.have.lengthOf(1);

            const [{ opts, body }] = capturedRequests;
            expect(opts.method).to.equal('POST');
            expect(opts.href).to.equal(`${testGotifyConfig.url}/message?token=${testGotifyConfig.token}`);
            expect(body).to.deep.equal({
                title: 'Uberspace: uu-notify',
                message: 'Update available ⬆️\nCurrent version: <=v1.3.0\nLatest version: v1.4.0',
                priority: 5,
                extras: {
                    'client::notification': {
                        click: {
                            url: 'https://github.com/franok/uu-notify/releases/tag/v1.4.0'
                        }
                    }
                }
            });
        });

        it('does not send notifications when no updates are available', async () => {
            gotifyUtils.notifyUpdatesAvailable([]);
            await new Promise((resolve) => setImmediate(resolve));

            expect(requestStub.called).to.equal(false);
        });
    });

    describe('notifyGithubApiError', () => {
        it('sends high-priority notification with formatted rate-limit reset time', async () => {
            const resetTimestamp = 1680000000;
            const err = {
                status: 403,
                message: 'API rate limit exceeded for 127.0.0.1. (But here is the good news)',
                headers: {
                    'x-ratelimit-reset': String(resetTimestamp)
                }
            };

            await gotifyUtils.notifyGithubApiError(err);

            expect(requestStub.calledOnce).to.equal(true);
            const [{ opts, body }] = capturedRequests;
            expect(opts.href).to.equal(`${testGotifyConfig.url}/message?token=${testGotifyConfig.token}`);

            const expectedResetIso = new Date(resetTimestamp * 1000).toISOString();
            expect(body.title).to.equal('HTTP 403: GitHub API');
            expect(body.message).to.equal(
                `API rate limit exceeded for 127.0.0.1. \nRate limit will be reset at ${expectedResetIso}.`
            );
            expect(body.priority).to.equal(9);
        });
    });

    describe('notifyGenericError', () => {
        it('sends high-priority notification with error message', async () => {
            await gotifyUtils.notifyGenericError(new Error('Something went wrong'));

            expect(requestStub.calledOnce).to.equal(true);
            const [{ body }] = capturedRequests;
            expect(body.title).to.equal('Error: uuNotify');
            expect(body.message).to.equal('Something went wrong');
            expect(body.priority).to.equal(9);
        });

        it('rejects when notification message is empty', async () => {
            let caught;
            try {
                await gotifyUtils.notifyGenericError({ message: '' });
            } catch (err) {
                caught = err;
            }

            expect(caught).to.be.an('error');
            expect(caught.message).to.equal('gotify message not defined');
            expect(requestStub.called).to.equal(false);
        });
    });
});
