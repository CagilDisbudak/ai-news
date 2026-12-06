/**
 * RSS 2.0 / RDF / Atom (YouTube dahil) ayrıştırıcı. Çıktı rss2json'ın kayıt
 * biçimine benzer; böylece aynı normalizeItem fonksiyonu kullanılır.
 */

function first(el, names) {
  for (const name of names) {
    const found = el.getElementsByTagName(name)[0];
    if (found) return found;
  }
  return null;
}

const textOf = (el, names) => first(el, names)?.textContent?.trim() || '';
const attrOf = (el, names, attr) => first(el, names)?.getAttribute(attr) || '';

function mediaImage(el) {
  const thumb = attrOf(el, ['media:thumbnail'], 'url');
  if (thumb) return thumb;
  for (const m of el.getElementsByTagName('media:content')) {
    const type = m.getAttribute('type') || '';
    const medium = m.getAttribute('medium') || '';
    if (medium === 'image' || type.startsWith('image')) return m.getAttribute('url') || '';
  }
  return '';
}

function parseRssItem(item) {
  const enclosure = first(item, ['enclosure']);
  return {
    title: textOf(item, ['title']),
    link: textOf(item, ['link']) || textOf(item, ['guid']),
    guid: textOf(item, ['guid']),
    pubDate: textOf(item, ['pubDate', 'dc:date', 'published', 'updated']),
    author: textOf(item, ['dc:creator', 'author']),
    description: textOf(item, ['description']),
    content: textOf(item, ['content:encoded']),
    thumbnail: mediaImage(item),
    enclosure: enclosure ? { link: enclosure.getAttribute('url') || '', type: enclosure.getAttribute('type') || '' } : null,
  };
}

function parseAtomEntry(entry) {
  const links = [...entry.getElementsByTagName('link')];
  const alternate = links.find((l) => (l.getAttribute('rel') || 'alternate') === 'alternate') || links[0];
  const enclosureLink = links.find((l) => l.getAttribute('rel') === 'enclosure');
  return {
    title: textOf(entry, ['title']),
    link: alternate?.getAttribute('href') || '',
    guid: textOf(entry, ['id']),
    pubDate: textOf(entry, ['published', 'updated']),
    author: textOf(entry, ['name']),
    description: textOf(entry, ['summary', 'media:description']),
    content: textOf(entry, ['content']),
    thumbnail: mediaImage(entry),
    videoId: textOf(entry, ['yt:videoId']),
    enclosure: enclosureLink ? { link: enclosureLink.getAttribute('href') || '', type: enclosureLink.getAttribute('type') || '' } : null,
  };
}

export function parseFeedXml(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText.trim(), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Feed XML ayrıştırılamadı');
  const items = [...doc.getElementsByTagName('item')];
  if (items.length) return items.map(parseRssItem);
  return [...doc.getElementsByTagName('entry')].map(parseAtomEntry);
}
