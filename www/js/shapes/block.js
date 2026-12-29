// A solid made of unit blocks: every place in a w by h by d box that `keep` says yes to.
// x runs left to right, y runs up, z runs towards you.
export const solid = (w, h, d, keep = () => true) => {
  const out = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < d; z++)
    if (keep(x, y, z)) out.push([x, y, z]);
  return out;
};
