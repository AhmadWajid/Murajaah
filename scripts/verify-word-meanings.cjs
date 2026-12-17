// Optional browser check. Start the app and run with playwright-core installed:
// node scripts/verify-word-meanings.cjs http://localhost:3000
require('../tests/register.cjs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { pageReferences } = require('../src/lib/readerIndex.ts')

async function verify(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    hasTouch: mobile, reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(8000)
  // Reproduce the different editions in 33:53. The second phrase differs,
  // but the third lines up with the end of the reader's translation.
  await page.route('https://api.alquran.cloud/v1/page/**', route => {
    const number = Number(new URL(route.request().url()).pathname.split('/')[3])
    const ayahs = pageReferences(number).map(({number, surah, numberInSurah}) => {
      const ref = surah.number + ':' + numberInSurah
      let text = require('../public/hifdh/' + surah.number + '.json').ayahs[ref].translation
      if (ref === '33:53') text = text.replace('unless permission', 'except when leave')
      return {number, text}
    })
    return route.fulfill({ json: { data: { ayahs } } })
  })
  async function open(ref) {
    await page.goto((process.argv[2] || 'http://localhost:3000') + '/quran?ayah=' + ref + '&memorize=1',
      {waitUntil:'domcontentloaded'})
    const panel = page.getByRole('region', { name: 'Memorize ' + ref, exact: true })
    await panel.locator('.reader-word[aria-pressed]').first().waitFor()
    await panel.locator('.translation-text').waitFor()
    await page.evaluate(async () => { await document.fonts.ready })
    return panel
  }
  const select = locator => mobile ? locator.tap() : locator.click()
  const panel = await open('33:53')
  const words = panel.locator('.reader-word[aria-pressed]')
  const card = panel.getByRole('status')
  for (const [index, meaning] of [[12, 'a meal,'], [13, 'not'], [14, 'to wait']]) {
    await select(words.nth(index))
    assert.equal(await card.locator('bdi').textContent(), await words.nth(index).textContent())
    assert.equal(await card.locator('span').textContent(), meaning)
    assert.match(await card.innerText(), /Hilali & Khan/)
    if (index === 13) assert.equal(await panel.locator('[data-tone=word]').textContent(), 'not')
  }
  await select(words.nth(14))
  assert.equal(await card.count(), 0)
  await words.nth(13).press('Enter')
  assert.equal(await card.locator('span').textContent(), 'not')
  await select(panel.getByRole('button', { name: 'Word meanings' }))
  await select(panel.getByRole('button', { name: 'Next word' }))
  assert.equal(await card.locator('span').textContent(), 'to wait')
  await select(panel.getByRole('button', { name: 'Hide phrase' }))
  assert.equal(await card.count(), 0)

  const other = await open('2:22')
  await select(other.locator('.reader-word[aria-pressed]').nth(2))
  const gloss = other.getByRole('status')
  assert.equal(await gloss.locator('span').textContent(), 'for you')
  assert.match(await gloss.innerText(), /Quran.com/)
  await select(gloss.getByText('Hilali & Khan context'))
  assert.match(await gloss.locator('details').innerText(), /made the earth/)

  const shared = await open('55:8')
  for (const index of [2, 3]) {
    await select(shared.locator('.reader-word[aria-pressed]').nth(index))
    assert.equal(await shared.getByRole('status').locator('span').textContent(), '(due) balance.')
    assert.match(await shared.getByRole('status').innerText(), /Shared meaning/)
    assert.equal(await shared.locator('summary').count(), 0)
  }
  await page.close()
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    await verify(browser, false)
    await verify(browser, true)
    console.log('Word meaning cards passed on desktop and touch layouts.')
  } finally {
    await browser.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
