// Bakes the title lettering (Cormorant Garamond, OFL) into a compact path file for 3D extrusion.
import opentype from 'opentype.js';
import { writeFileSync, readFileSync } from 'fs';
const buf = readFileSync('node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-normal.woff');
const f = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const out = {};
for (const ch of 'THEIMPOSBL') {
  const g = f.charToGlyph(ch), p = g.getPath(0, 0, 1);
  out[ch] = { w: +(g.advanceWidth / f.unitsPerEm).toFixed(4), c: p.commands.map((c) => [c.type, ...['x1', 'y1', 'x2', 'y2', 'x', 'y'].filter((k) => k in c).map((k) => +(k[0] === 'y' ? -c[k] : c[k]).toFixed(4))]) };
}
writeFileSync('src/assets/title.json', JSON.stringify(out));
