// Optional browser regression test. Run with tsx and playwright-core installed:
// npx playwright-core install chromium webkit
// npx tsx scripts/verify-arabic-ink.mjs webkit 36
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { ReadingWord } from '../src/components/ColoredText.tsx'
import { edition } from '../src/lib/tajweed/edition.ts'

const playwright = createRequire(import.meta.url)('playwright-core')
const engine = process.argv[2] ?? 'chromium'
const size = Number(process.argv[3] ?? 36)
const words = [...new Set(Object.values(edition.ayahs).flatMap(text => text.split(' ')))]
const css = readFileSync('src/app/globals.css', 'utf8').replace(/^@import .*$/gm, '')
const columns = 5, rows = 36, batch = columns * rows
const cell = 6 * size, line = Math.ceil(2.25 * size)
const width = columns * cell * 2, height = rows * line

function pair(text) {
  // Stress every join, including boundaries absent from the default palette.
  const marks = []
  Array.from(text).forEach((ch, start) => {
    if (!/\p{M}/u.test(ch)) marks.push({ start, end: start + 1, topicId: marks.length % 2 ? 'madd' : 'hams' })
  })
  const colored = renderToStaticMarkup(createElement(ReadingWord, { text, marks }))
  return '<div>' + text + '</div><div>' + colored + '</div>'
}

const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH })
try {
  const page = await browser.newPage({ viewport: {width, height} })
  // Plain black, red and blue all have zero green. The green channel on
  // white therefore measures ink coverage independently of text color.
  await page.setContent(`<style>${css}
    body { margin:0; display:grid; grid-template-columns:repeat(${columns * 2},${cell}px);
      align-content:start; font:${size}px/${line}px UthmanicHafs_V22; text-align:center;
      color:black; background:white; text-rendering:optimizeLegibility }
    div { white-space:nowrap }
    span[style*="color:"] { color:red!important }
    span[style*="#4338ca"] { color:blue!important }
    [data-ink] { --ink-first:blue!important; --ink-last:red!important }
  </style><body lang="ar" dir="rtl"></body>`)
  assert.ok(await page.evaluate(async () => (await document.fonts.load('36px UthmanicHafs_V22')).length))
  for (let k = 0; k < words.length; k += batch) {
    const chunk = words.slice(k, k + batch)
    await page.evaluate(html => { document.body.innerHTML = html }, chunk.map(pair).join(''))
    const screenshot = sharp(await page.screenshot())
    if (k === 0) {
      const pixels = await screenshot.clone().removeAlpha().raw().toBuffer()
      // Plain text on both sides would otherwise pass the comparison.
      assert.ok(pixels.includes(Buffer.from([255, 0, 0, 255, 0, 0])), 'Missing red runs')
      assert.ok(pixels.includes(Buffer.from([0, 0, 255, 0, 0, 255])), 'Missing blue runs')
    }
    const green = await screenshot.extractChannel('green').raw().toBuffer()
    for (let y = 0; y < height; y++) {
      for (let col = 0; col < columns; col++) {
        const start = y * width + width - (2 * col + 1) * cell
        for (let i = start; i < start + cell; i++) {
          const painted = i - cell
          if (green[i] >= 90 || green[painted] <= 230) continue
          // Allow one pixel of variation from subpixel positioning.
          const nearby = [-1, 0, 1].some(dy =>
            [-1, 0, 1].some(dx => green[painted + dy * width + dx] < 190))
          assert.ok(nearby, 'Missing ink in ' + chunk[Math.floor(y / line) * columns + col])
        }
      }
    }
  }
  console.log({ engine, size, words: words.length })
} finally {
  await browser.close()
}
