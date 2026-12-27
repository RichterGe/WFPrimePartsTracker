import { describe, expect, it } from 'vitest';
import { extractWikiAcquisitionFromHtml, getWikiTitleFromUrl } from '../lib/wikiAcquisition';

describe('wikiAcquisition parser', () => {
  it('extracts page titles from Warframe Wiki URLs', () => {
    expect(getWikiTitleFromUrl('https://wiki.warframe.com/w/Ack_%26_Brunt')).toBe('Ack & Brunt');
    expect(getWikiTitleFromUrl('https://wiki.warframe.com/w/Kuva_Bramma')).toBe('Kuva Bramma');
    expect(getWikiTitleFromUrl('https://example.com/other')).toBeNull();
  });

  it('extracts Acquisition prose paragraphs, preserves Standing labels, and skips tables and boilerplate', () => {
    const html = `
      <div class="mw-parser-output">
        <p>Intro text before acquisition.</p>
        <div class="mw-heading mw-heading2"><h2 id="Acquisition">Acquisition</h2></div>
        <p>The blueprint can be bought from <a href="/w/Father" title="Father">Father</a> for
          <b><span style="display:none" class="sortkey">500&#160;<a href="/w/Standing" title="Standing">Standing</a></span>
          <span class="mobile-hidden"><span class="icon"><a href="/w/Standing" title="Standing"><img src="x.png" /></a></span>&#160;500</span></b>
          at Rank 0 with Entrati.<sup class="reference">[1]</sup>
        </p>
        <div style="overflow-x:auto;">
          <table class="article-table acquisition-table">
            <tr><td>Item</td><td>Chance</td></tr>
          </table>
        </div>
        <p>Alternatively, blueprints can also be traded or earned from Isolation Vault bounties on Deimos.</p>
        <p>All drop rates data is obtained from DE's official drop tables stored on Module:DropTables/data.</p>
        <div class="mw-heading mw-heading2"><h2 id="Notes">Notes</h2></div>
        <p>This belongs to Notes and must not be included.</p>
      </div>
    `;

    const res = extractWikiAcquisitionFromHtml(html, 'Vermisplicer');
    expect(res.section).toBe('Acquisition');
    expect(res.paragraphs).toHaveLength(2);
    expect(res.paragraphs[0]).toBe(
      'The blueprint can be bought from Father for 500 Standing at Rank 0 with Entrati.',
    );
    expect(res.paragraphs[1]).toBe(
      'Alternatively, blueprints can also be traded or earned from Isolation Vault bounties on Deimos.',
    );
  });

  it('falls back to lead Summary paragraphs when an article has no Acquisition heading', () => {
    const html = `
      <div class="mw-parser-output">
        <p>The Mote Amp is the starter Amp given by Quill Onkko in Cetus after completing Saya's Vigil.</p>
        <div class="mw-heading mw-heading2"><h2 id="Trivia">Trivia</h2></div>
        <p>Some trivia paragraph.</p>
      </div>
    `;

    const res = extractWikiAcquisitionFromHtml(html, 'Mote Amp');
    expect(res.section).toBe('Summary');
    expect(res.paragraphs).toEqual([
      "The Mote Amp is the starter Amp given by Quill Onkko in Cetus after completing Saya's Vigil.",
    ]);
  });
});
