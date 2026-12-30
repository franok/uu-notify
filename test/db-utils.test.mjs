import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { expect } from 'chai';
import * as dbUtils from '../util/db-utils.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.resolve(__dirname, '../uberspace-software-updates.json');

describe('db utils', () => {
    let originalExisted = false;
    let originalContent = null;

    beforeEach(() => {
        originalExisted = fs.existsSync(dbPath);
        if (originalExisted) {
            originalContent = fs.readFileSync(dbPath);
        }
    });

    afterEach(() => {
        if (originalExisted) {
            fs.writeFileSync(dbPath, originalContent);
        } else if (fs.existsSync(dbPath)) {
            fs.unlinkSync(dbPath);
        }
    });

    describe('getSoftwareJson', () => {
        it('initializes an empty JSON array file when db file does not exist', () => {
            if (fs.existsSync(dbPath)) {
                fs.unlinkSync(dbPath);
            }

            const result = dbUtils.getSoftwareJson();

            expect(result).to.deep.equal([]);
            expect(fs.existsSync(dbPath)).to.equal(true);
            expect(fs.readFileSync(dbPath, 'utf8')).to.equal('[]');
        });

        it('reads and parses existing JSON data when db file already exists', () => {
            const existing = [
                {
                    name: 'uu-notify',
                    softwareVersion: 'v1.4.0',
                    lastUpdated: '2023-04-08T00:00:00Z'
                }
            ];
            fs.writeFileSync(dbPath, JSON.stringify(existing));

            const result = dbUtils.getSoftwareJson();

            expect(result).to.deep.equal(existing);
        });
    });

    describe('updateSoftwareUpdates', () => {
        it('persists updated software records as JSON', async () => {
            const updates = [
                {
                    name: 'uu-notify',
                    oldVersion: 'v1.3.0',
                    softwareVersion: 'v1.4.0',
                    lastUpdated: '2023-04-08T00:00:00Z',
                    releaseUrl: 'https://github.com/franok/uu-notify/releases/tag/v1.4.0',
                    preRelease: false
                }
            ];

            await dbUtils.updateSoftwareUpdates(updates);

            expect(JSON.parse(fs.readFileSync(dbPath, 'utf8'))).to.deep.equal(updates);
            expect(dbUtils.getSoftwareJson()).to.deep.equal(updates);
        });

        it('overwrites previous records with the latest array', async () => {
            await dbUtils.updateSoftwareUpdates([{ name: 'old-app', softwareVersion: 'v1.0.0' }]);
            await dbUtils.updateSoftwareUpdates([{ name: 'new-app', softwareVersion: 'v2.0.0' }]);

            expect(dbUtils.getSoftwareJson()).to.deep.equal([{ name: 'new-app', softwareVersion: 'v2.0.0' }]);
        });
    });
});
