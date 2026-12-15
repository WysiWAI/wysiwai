export const DEFAULT_GROUPS = [
  { id: 'color', label: '颜色', kind: 'color', prefixes: ['--color-', '--c-', '--colour-'] },
  { id: 'fontSize', label: '字号', kind: 'size', prefixes: ['--fs-', '--font-size-', '--text-', '--t-'] },
  { id: 'fontWeight', label: '字重', kind: 'weight', prefixes: ['--fw-', '--font-weight-', '--weight-'] },
  { id: 'lineHeight', label: '行高', kind: 'lineHeight', prefixes: ['--lh-', '--line-height-', '--leading-'] },
  { id: 'space', label: '间距', kind: 'size', prefixes: ['--space-', '--spacing-', '--gap-', '--sp-'] },
  { id: 'radius', label: '圆角', kind: 'size', prefixes: ['--radius-', '--r-', '--rounded-'] },
  { id: 'shadow', label: '阴影', kind: 'shadow', prefixes: ['--shadow-', '--elevation-'] },
  { id: 'asset', label: '素材', kind: 'size', prefixes: ['--fx-'] },

  { id: 'fontFamily', label: '字体', kind: 'fontFamily', prefixes: ['--font-'] },
]
export const OTHER_GROUP={id:"other",label:"其他",kind:"other",prefixes:[]}
export function fitsKind(kind, value, isColor) {
  const v = value.trim();
  if (kind === 'color') return isColor(v);
  if (kind === 'size') return /^-?[\d.]+(px|rem|em|%|vw|vh)?$/.test(v) || /^(clamp|min|max|calc)\(/.test(v);
  if (kind === 'weight') return /^\d{3}$/.test(v) || /^(normal|bold|bolder|lighter)$/.test(v);
  if (kind === 'lineHeight') return /^[\d.]+(px|rem|em|%)?$/.test(v) || v === 'normal';
  if (kind === 'shadow') return v === 'none' || /(px|rem)/.test(v);
  if (kind === 'fontFamily') return !isColor(v) && !/^-?[\d.]+[a-z%]*$/i.test(v);
  return true;
}


export function classify(name, value, groups, isColor) {
  for (const group of groups) {
    if (!group.prefixes.some((p) => name.startsWith(p))) continue;
    if (fitsKind(group.kind, value, isColor)) return group;
  }
  const colorGroup = groups.find((g) => g.kind === 'color');
  if (colorGroup && isColor(value.trim())) return colorGroup;
  return OTHER_GROUP;
}

export function normalize(user){
  const groups=(user.groups || DEFAULT_GROUPS).map(g=>({
    ...g,prefixes:[...g.prefixes,...(user.extraPrefixes?.[g.id] || [])]
  }))
  const order=user.order || groups.map(g=>g.id)
  const rank=g=>order.includes(g.id)?order.indexOf(g.id):order.length
  return {
    targets:[], labels:{}, pages:[], accents:[], colorIgnore:[], hide:[], states:[],
    selectionMode:'leaf', storagePrefix:'wysiwai',
    ...user,
    limits:{color:5,accent:3,...user.limits},
    groups, displayGroups:[...groups].sort((a,b)=>rank(a)-rank(b)),
    assets:(user.materials||user.assets||[]).map(a=>({...a,selector:a.owner||a.selector})),
    layers:[...(user.layers||[]),...Object.entries(user.names||{}).map(([selector,name])=>({selector,name}))],
    fonts:(user.fonts || []).map(f=>typeof f==='string'?{name:f,value:f}:f)
  }
}
