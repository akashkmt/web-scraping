import fs from "node:fs/promises";
import pLimit from "p-limit";
import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import type { Browser } from "puppeteer";
import { resources } from "../resources";

type Metadata = {
  name: string;
  url: string;
};

type DatasetItem = {
  pageContent: string | null;
  metadata: Metadata;
};

const getPageContent = async (browser: Browser, url: string) => {
  const page = await browser.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
    return await page.content();
  } finally {
    await page.close();
  }
};

const main = async () => {
  await fs.mkdir("./dataset/pageContent", { recursive: true });

  const resourcesToScrape = resources;

  if (resourcesToScrape.length === 0) {
    console.error("No resources to scrape.");
    process.exit(1);
  }

  console.log(`Found ${resourcesToScrape.length} resources to scrape.`);

  const limit = pLimit(10);
  const browser = await (puppeteer as any).use(StealthPlugin()).launch();
  const dataset: DatasetItem[] = [];

  const promises = resourcesToScrape.map((resource, i) =>
    limit(async () => {
      try {
        const html = await getPageContent(browser as Browser, resource.url);
        const filePath = `./dataset/pageContent/${resource.name}.html`;
        await fs.writeFile(filePath, html);
        dataset.push({ pageContent: filePath, metadata: resource });
        console.log(
          `[${i + 1}/${resourcesToScrape.length}] done: ${resource.url}`,
        );
      } catch (err: any) {
        dataset.push({ pageContent: null, metadata: resource });
        console.log(
          `[${i + 1}/${resourcesToScrape.length}] failed (metadata-only): ${resource.url} - ${err.message}`,
        );
      }
    }),
  );

  await Promise.all(promises);
  await (browser as Browser).close();

  await fs.writeFile("./dataset/index.json", JSON.stringify(dataset, null, 2));
  console.log(
    `Dataset saved: ${dataset.length} entries in ./dataset/index.json`,
  );
};

console.log("Generating dataset...");

main()
  .then(() => console.log("Done."))
  .catch(console.error);
