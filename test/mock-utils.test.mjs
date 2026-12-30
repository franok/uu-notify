import { expect } from 'chai';
import * as mockUtils from '../util/mock-utils.mjs';
import { latestReleaseResponse } from '../mocks/octokit-mock.mjs';

describe('mockUtils', () => {
    it('returns the mock latest release response', () => {
        const response = mockUtils.octokitLatestReleaseResponse();

        expect(response).to.equal(latestReleaseResponse);
        expect(response).to.have.property('tag_name', 'v2.0.22');
        expect(response).to.have.property('published_at');
        expect(response).to.have.property('html_url');
        expect(response).to.have.property('prerelease', false);
    });
});
