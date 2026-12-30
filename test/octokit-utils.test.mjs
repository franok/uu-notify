import { expect } from 'chai';
import sinon from 'sinon';
import * as octokitUtils from '../util/octokit-utils.mjs';
import { latestReleaseResponse } from '../mocks/octokit-mock.mjs';

const softwareStub = [
    {
        name: 'uu-notify',
        feedUrl: 'https://github.com/franok/uu-notify/releases.atom',
        github: {
            org: 'franok',
            repo: 'uu-notify'
        }
    }
];

function createJsonResponse(url, status, payload) {
    return {
        url,
        status,
        headers: new Map([['content-type', 'application/json']]),
        json: async () => payload,
        text: async () => JSON.stringify(payload)
    };
}

describe('octokitUtils', () => {
    let originalNodeEnv;
    let hadGlobalFetch;
    let originalGlobalFetch;

    beforeEach(() => {
        originalNodeEnv = process.env.NODE_ENV;
        hadGlobalFetch = Object.prototype.hasOwnProperty.call(globalThis, 'fetch');
        originalGlobalFetch = globalThis.fetch;
    });

    afterEach(() => {
        sinon.restore();
        if (originalNodeEnv === undefined) {
            delete process.env.NODE_ENV;
        } else {
            process.env.NODE_ENV = originalNodeEnv;
        }
        if (hadGlobalFetch) {
            globalThis.fetch = originalGlobalFetch;
        } else {
            delete globalThis.fetch;
        }
    });

    it('retrieves mock release information in development mode', async () => {
        process.env.NODE_ENV = 'development';

        const result = await octokitUtils.retrieveLatestReleaseInformation(softwareStub);

        expect(result).to.have.lengthOf(1);
        expect(result[0]).to.include({
            name: 'uu-notify',
            feedUrl: 'https://github.com/franok/uu-notify/releases.atom'
        });
        expect(result[0].releaseInformation).to.deep.equal(latestReleaseResponse);
    });

    it('retrieves release information from GitHub API when not in development mode', async () => {
        process.env.NODE_ENV = 'production';
        const releasePayload = {
            tag_name: 'v1.4.0',
            published_at: '2023-04-08T10:00:00Z',
            html_url: 'https://github.com/franok/uu-notify/releases/tag/v1.4.0',
            prerelease: false
        };
        const fetchStub = sinon.stub().callsFake(async (url) => createJsonResponse(url, 200, releasePayload));
        globalThis.fetch = fetchStub;

        const result = await octokitUtils.retrieveLatestReleaseInformation(softwareStub);

        expect(fetchStub.calledOnce).to.equal(true);
        expect(fetchStub.firstCall.args[0]).to.equal(
            'https://api.github.com/repos/franok/uu-notify/releases/latest'
        );
        expect(result[0].releaseInformation).to.deep.equal(releasePayload);
    });

    it('logs and rethrows HttpError on failed GitHub API responses', async () => {
        process.env.NODE_ENV = 'production';
        const debugStub = sinon.stub(console, 'debug');
        globalThis.fetch = sinon.stub().callsFake(async (url) =>
            createJsonResponse(url, 403, {
                message: 'API rate limit exceeded',
                documentation_url: 'https://docs.github.com/rest/overview/resources-in-the-rest-api#rate-limiting'
            })
        );

        let caught;
        try {
            await octokitUtils.retrieveLatestReleaseInformation(softwareStub);
        } catch (err) {
            caught = err;
        }

        expect(caught).to.be.an('error');
        expect(caught.name).to.equal('HttpError');
        expect(caught.status).to.equal(403);
        expect(debugStub.calledOnceWithExactly("Error of type 'HttpError' occurred during octokit request.")).to.equal(true);
    });
});
