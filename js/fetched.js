export const fetched = async (src) => { const r = await fetch(src); if (!r.ok) throw new Error(`読み込めません: ${src}`); return URL.createObjectURL(await r.blob()); };
