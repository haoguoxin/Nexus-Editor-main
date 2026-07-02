import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox']
});

const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 800 });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2', timeout: 15000 });
await new Promise(r => setTimeout(r, 2000));

// Screenshot before collapse
await page.screenshot({ path: '/tmp/nexus-before-collapse.png' });
console.log('Before collapse screenshot saved');

// Find and click vault collapse button
const allBtns = await page.$$('button');
for (const btn of allBtns) {
  const text = await btn.evaluate(el => el.textContent.trim());
  if (text === '◀') {
    const title = await btn.evaluate(el => el.title);
    if (title === 'Collapse panel') {
      await btn.click();
      console.log('Clicked vault collapse');
      break;
    }
  }
}

await new Promise(r => setTimeout(r, 500));

// Re-query buttons for backlinks
const allBtns2 = await page.$$('button');
let clickedBacklinks = false;
for (const btn of allBtns2) {
  if (clickedBacklinks) break;
  const text = await btn.evaluate(el => el.textContent.trim());
  if (text === '◀') {
    const title = await btn.evaluate(el => el.title);
    if (title === 'Collapse panel') {
      await btn.click();
      clickedBacklinks = true;
      console.log('Clicked backlinks collapse');
    }
  }
}

await new Promise(r => setTimeout(r, 500));

// Screenshot after collapse
await page.screenshot({ path: '/tmp/nexus-after-collapse.png' });
console.log('After collapse screenshot saved');

await browser.close();
