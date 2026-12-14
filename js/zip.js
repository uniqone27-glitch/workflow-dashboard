// 첨부 파일 「전체 받기」용 ZIP 만들기 (외부 라이브러리 없음, 무압축 저장 방식)
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').trim() || 'file';

// 같은 이름의 파일이 여러 개면 뒤에 (2), (3)… 을 붙임
export function uniqueNames(names) {
  const used = new Set();
  return names.map((raw) => {
    const name = safeName(raw);
    const dot = name.lastIndexOf('.');
    const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let out = name;
    for (let n = 2; used.has(out.toLowerCase()); n++) out = `${base} (${n})${ext}`;
    used.add(out.toLowerCase());
    return out;
  });
}

// files: [{ name, data: Uint8Array }] → ZIP Blob (파일 이름은 UTF-8)
export function makeZip(files) {
  const enc = new TextEncoder();
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const record = (fields) => {
    const size = fields.reduce((a, [n]) => a + n, 0);
    const view = new DataView(new ArrayBuffer(size));
    let p = 0;
    for (const [n, v] of fields) {
      if (n === 2) view.setUint16(p, v, true); else view.setUint32(p, v, true);
      p += n;
    }
    return new Uint8Array(view.buffer);
  };

  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const len = f.data.length;
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, len], [4, len], [2, name.length], [2, 0]];
    parts.push(record([[4, 0x04034b50], ...common]), name, f.data);
    central.push(record([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
    offset += 30 + name.length + len;
  }
  const centralSize = central.reduce((a, b) => a + b.length, 0);
  const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, centralSize], [4, offset], [2, 0]]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
