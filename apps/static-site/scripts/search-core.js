/** @typedef {{ slug: string, title: string, excerpt: string, tags: string[], sections: Array<{ heading: string, body: string }> }} Article */
/** @typedef {{ id: string, sectionId: string, slug: string, title: string, heading: string, anchor: string, tags: string[], text: string }} SearchChunk */

function terms(value) {
  const tokens = value.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\bgoogle\s+cloud\b/g, " gcp ")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
  return tokens.map((token) => canonicalTerms.get(token) ?? token);
}

const canonicalTerms = new Map([
  ["cheap", "cost"], ["inexpensive", "cost"], ["costs", "cost"],
  ["assistant", "agent"], ["assistants", "agent"], ["agents", "agent"],
  ["retrieves", "retrieve"], ["retrieving", "retrieve"], ["retrieved", "retrieve"], ["retrieval", "retrieve"],
  ["safely", "safe"], ["safety", "safe"], ["securely", "safe"],
  ["information", "context"], ["website", "site"]
]);

const stopWords = new Set("a an and are about as at be been being by can could did do does for from how i in into is it may might me my of on or should that the this to was were what when where which who why will with would".split(" "));

function sectionAnchor(heading) {
  return heading.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** @param {Article[]} articles @param {{ maxWords?: number, overlapWords?: number }} [options] @returns {SearchChunk[]} */
function buildChunks(articles, { maxWords = 180, overlapWords = 30 } = {}) {
  const chunks = [];
  for (const article of articles) {
    for (const section of article.sections) {
      const words = section.body.trim().split(/\s+/).filter(Boolean);
      const anchor = sectionAnchor(section.heading);
      let start = 0;
      let index = 1;
      while (start < words.length) {
        const end = Math.min(start + maxWords, words.length);
        chunks.push({
          id: `${article.slug}#${anchor}-${index}`,
          sectionId: `${article.slug}#${anchor}`,
          slug: article.slug,
          title: article.title,
          excerpt: article.excerpt,
          heading: section.heading,
          anchor,
          tags: article.tags,
          text: words.slice(start, end).join(" ")
        });
        if (end === words.length) break;
        start = Math.max(start + 1, end - overlapWords);
        index += 1;
      }
    }
  }
  return chunks;
}

/** @param {SearchChunk[]} chunks @param {string} query */
function rankChunks(chunks, query) {
  const queryTerms = [...new Set(terms(query).filter((term) => term.length > 1 && !stopWords.has(term)))];
  if (!queryTerms.length) return [];

  const groups = new Map();
  for (const chunk of chunks) {
    if (!groups.has(chunk.slug)) groups.set(chunk.slug, []);
    groups.get(chunk.slug).push(chunk);
  }

  const ranked = [];
  for (const articleChunks of groups.values()) {
    const article = articleChunks[0];
    const fields = {
      title: new Set(terms(article.title)),
      tags: new Set(terms(article.tags.join(" "))),
      excerpt: new Set(terms(article.excerpt)),
      body: new Set(terms(articleChunks.map(({ text }) => text).join(" ")))
    };
    let articleScore = 0;
    let articleEvidence = 0;
    let articleStrongMatch = false;
    for (const term of queryTerms) {
      const inTitle = fields.title.has(term);
      const inTags = fields.tags.has(term);
      const inExcerpt = fields.excerpt.has(term);
      const inBody = fields.body.has(term);
      if (inTitle || inTags || inExcerpt || inBody) articleEvidence += 1;
      if (inTitle || inTags) articleStrongMatch = true;
      articleScore += (inTitle ? 5 : 0) + (inTags ? 3 : 0) + (inExcerpt ? 2 : 0) + (inBody ? 1 : 0);
    }
    if (articleScore < 3 || (!articleStrongMatch && articleEvidence < 2)) continue;

    for (const chunk of articleChunks) {
      const heading = new Set(terms(chunk.heading));
      const body = new Set(terms(chunk.text));
      let sectionScore = 0;
      let sectionEvidence = 0;
      let headingMatch = false;
      for (const term of queryTerms) {
        const inHeading = heading.has(term);
        const inBody = body.has(term);
        if (inHeading || inBody) sectionEvidence += 1;
        if (inHeading) headingMatch = true;
        sectionScore += (inHeading ? 4 : 0) + (inBody ? 1 : 0);
      }
      const singleConceptMatch = queryTerms.length === 1 && sectionEvidence === 1;
      if (sectionScore > 0 && (headingMatch || sectionEvidence >= 2 || singleConceptMatch)) {
        ranked.push({ chunk, score: articleScore * 10 + sectionScore });
      }
    }
  }
  return ranked.sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id));
}

/** @param {SearchChunk[]} chunks @param {string} query @param {{ minScore?: number }} [options] */
function rankChunksBm25(chunks, query, { minScore = 0.5 } = {}) {
  const queryTerms = [...new Set(terms(query).filter((term) => term.length > 1 && !stopWords.has(term)))];
  if (!queryTerms.length || !chunks.length) return [];

  const fields = [
    { name: "title", weight: 1.2 },
    { name: "tags", weight: 1.4 },
    { name: "heading", weight: 2.2 },
    { name: "text", weight: 1 }
  ];
  const documents = chunks.map((chunk) => {
    const tokens = Object.fromEntries(fields.map(({ name }) => [name, terms(name === "tags" ? chunk.tags.join(" ") : chunk[name])
      .filter((term) => !stopWords.has(term))]));
    return { chunk, tokens };
  });
  const documentCount = documents.length;
  const averageLength = Object.fromEntries(fields.map(({ name }) => [
    name,
    documents.reduce((sum, doc) => sum + doc.tokens[name].length, 0) / documentCount || 1
  ]));
  const documentFrequency = Object.fromEntries(fields.map(({ name }) => {
    const frequencies = new Map();
    for (const doc of documents) {
      for (const term of new Set(doc.tokens[name])) frequencies.set(term, (frequencies.get(term) ?? 0) + 1);
    }
    return [name, frequencies];
  }));

  const k1 = 1.2;
  const b = 0.75;
  return documents.map(({ chunk, tokens }) => {
    let score = 0;
    let sectionEvidence = 0;
    for (const term of queryTerms) {
      if (tokens.heading.includes(term) || tokens.text.includes(term)) sectionEvidence += 1;
      for (const { name, weight } of fields) {
        const tokenList = tokens[name];
        const frequency = tokenList.filter((token) => token === term).length;
        if (!frequency) continue;
        const df = documentFrequency[name].get(term) ?? 0;
        const idf = Math.log(1 + (documentCount - df + 0.5) / (df + 0.5));
        const lengthRatio = tokenList.length / averageLength[name];
        const normalizedFrequency = frequency * (k1 + 1) / (frequency + k1 * (1 - b + b * lengthRatio));
        score += weight * idf * normalizedFrequency;
      }
    }
    return { chunk, score, sectionEvidence };
  }).filter(({ score, sectionEvidence }) => score >= minScore && sectionEvidence > 0)
    .sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id));
}

module.exports = { buildChunks, rankChunks, rankChunksBm25, sectionAnchor };
