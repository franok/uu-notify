import { expect } from 'chai';
import * as utilityFunctions from '../util/utility-functions.mjs';

describe('utility functions', () => {
    describe('mapAsync', () => {
        it('maps async callbacks over an array preserving order', async () => {
            const result = await utilityFunctions.mapAsync([1, 2, 3], async (n) => n * 2);
            expect(result).to.deep.equal([2, 4, 6]);
        });

        it('returns an empty array for empty input', async () => {
            const result = await utilityFunctions.mapAsync([], async (n) => n);
            expect(result).to.deep.equal([]);
        });

        it('propagates errors rejected by callbacks', async () => {
            let caught;
            try {
                await utilityFunctions.mapAsync([1, 2], async (n) => {
                    if (n === 2) {
                        throw new Error('async failure');
                    }
                    return n;
                });
            } catch (err) {
                caught = err;
            }
            expect(caught).to.be.an('error');
            expect(caught.message).to.equal('async failure');
        });
    });

    describe('compareLastInfosWithCurrentSoftwareDepsList', () => {
        it('merges matching oldData version and timestamp with current softwareDeps', async () => {
            const oldData = [
                {
                    name: 'uu-notify',
                    softwareVersion: 'v1.3.0',
                    lastUpdated: '2023-01-01T00:00:00Z'
                },
                {
                    name: 'removed-app',
                    softwareVersion: 'v0.9.0',
                    lastUpdated: '2022-05-01T00:00:00Z'
                }
            ];
            const softwareDeps = [
                {
                    name: 'uu-notify',
                    feedUrl: 'https://github.com/franok/uu-notify/releases.atom',
                    github: { org: 'franok', repo: 'uu-notify' }
                },
                {
                    name: 'new-app',
                    feedUrl: 'https://github.com/example/new-app/releases.atom',
                    github: { org: 'example', repo: 'new-app' }
                }
            ];

            const result = await utilityFunctions.compareLastInfosWithCurrentSoftwareDepsList(oldData, softwareDeps);

            expect(result).to.deep.equal([
                {
                    name: 'uu-notify',
                    feedUrl: 'https://github.com/franok/uu-notify/releases.atom',
                    github: { org: 'franok', repo: 'uu-notify' },
                    softwareVersion: 'v1.3.0',
                    lastUpdated: '2023-01-01T00:00:00Z'
                },
                {
                    name: 'new-app',
                    feedUrl: 'https://github.com/example/new-app/releases.atom',
                    github: { org: 'example', repo: 'new-app' },
                    softwareVersion: null,
                    lastUpdated: null
                }
            ]);
        });

        it('defaults missing softwareVersion or lastUpdated to null', async () => {
            const oldData = [{ name: 'uu-notify' }];
            const softwareDeps = [{ name: 'uu-notify', github: { org: 'franok', repo: 'uu-notify' } }];

            const result = await utilityFunctions.compareLastInfosWithCurrentSoftwareDepsList(oldData, softwareDeps);

            expect(result).to.deep.equal([
                {
                    name: 'uu-notify',
                    github: { org: 'franok', repo: 'uu-notify' },
                    softwareVersion: null,
                    lastUpdated: null
                }
            ]);
        });

        it('returns empty array when softwareDeps is empty', async () => {
            const result = await utilityFunctions.compareLastInfosWithCurrentSoftwareDepsList(
                [{ name: 'uu-notify', softwareVersion: 'v1.0.0', lastUpdated: '2023-01-01T00:00:00Z' }],
                []
            );
            expect(result).to.deep.equal([]);
        });
    });

    describe('isUpdateAvailable', () => {
        it('returns only entries whose lastUpdated differs from releaseInformation.published_at', () => {
            const input = [
                {
                    name: 'up-to-date',
                    lastUpdated: '2023-04-01T12:00:00Z',
                    releaseInformation: { published_at: '2023-04-01T12:00:00Z' }
                },
                {
                    name: 'updated',
                    lastUpdated: '2023-03-01T12:00:00Z',
                    releaseInformation: { published_at: '2023-04-02T12:00:00Z' }
                },
                {
                    name: 'first-check',
                    lastUpdated: null,
                    releaseInformation: { published_at: '2023-04-03T12:00:00Z' }
                }
            ];

            const result = utilityFunctions.isUpdateAvailable(input);

            expect(result.map((sw) => sw.name)).to.deep.equal(['updated', 'first-check']);
        });

        it('returns an empty array when no updates are available', () => {
            const input = [
                {
                    name: 'up-to-date',
                    lastUpdated: '2023-04-01T12:00:00Z',
                    releaseInformation: { published_at: '2023-04-01T12:00:00Z' }
                }
            ];

            expect(utilityFunctions.isUpdateAvailable(input)).to.deep.equal([]);
        });
    });

    describe('updateData', () => {
        it('maps releaseInformation fields and clears releaseInformation', () => {
            const input = [
                {
                    name: 'uu-notify',
                    feedUrl: 'https://github.com/franok/uu-notify/releases.atom',
                    github: { org: 'franok', repo: 'uu-notify' },
                    softwareVersion: 'v1.3.0',
                    lastUpdated: '2023-01-01T00:00:00Z',
                    releaseInformation: {
                        published_at: '2023-04-08T10:00:00Z',
                        tag_name: 'v1.4.0',
                        html_url: 'https://github.com/franok/uu-notify/releases/tag/v1.4.0',
                        prerelease: false
                    }
                }
            ];

            const result = utilityFunctions.updateData(input);

            expect(result).to.deep.equal([
                {
                    name: 'uu-notify',
                    feedUrl: 'https://github.com/franok/uu-notify/releases.atom',
                    github: { org: 'franok', repo: 'uu-notify' },
                    lastUpdated: '2023-04-08T10:00:00Z',
                    oldVersion: 'v1.3.0',
                    softwareVersion: 'v1.4.0',
                    releaseUrl: 'https://github.com/franok/uu-notify/releases/tag/v1.4.0',
                    preRelease: false,
                    releaseInformation: undefined
                }
            ]);
        });
    });

    describe('prepareDataForNotification', () => {
        it('transforms software entries for notification using updateData format', () => {
            const input = [
                {
                    name: 'gotify',
                    softwareVersion: null,
                    lastUpdated: null,
                    releaseInformation: {
                        published_at: '2021-04-16T18:11:16Z',
                        tag_name: 'v2.0.22',
                        html_url: 'https://github.com/gotify/server/releases/tag/v2.0.22',
                        prerelease: true
                    }
                }
            ];

            const result = utilityFunctions.prepareDataForNotification(input);

            expect(result).to.deep.equal([
                {
                    name: 'gotify',
                    lastUpdated: '2021-04-16T18:11:16Z',
                    oldVersion: null,
                    softwareVersion: 'v2.0.22',
                    releaseUrl: 'https://github.com/gotify/server/releases/tag/v2.0.22',
                    preRelease: true,
                    releaseInformation: undefined
                }
            ]);
        });
    });
});
