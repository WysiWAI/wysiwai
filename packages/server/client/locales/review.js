export const words={
  en:{edge:(kind,side)=>side[0].toUpperCase()+side.slice(1)+' '+kind,yes:'Will write',no:'Cannot write',new:'New file',notes:n=>`${n} note${n===1?'':'s'} will stay`,details:'Details',export:'Export changes for AI',saved:(n,m)=>`Wrote ${n} change${n===1?'':'s'}`+(m?`, ${m} still pending`:''),views:{wide:'Wide',768:'Tablet',390:'Phone'},
    failed:n=>n+(n===1?' change':' changes')+' did not take effect or could not be verified. Check details or undo.',
    reasons:{
      important:'A stronger rule (!important) takes priority. Export this change for AI to edit the original.',
      inline:'The page fixes this value for all sizes. Export it for AI to separate by size.',
      head:'There is no reliable place to attach the new file. Export the change for AI.',
      view:'This change cannot be limited to this size. Export it for AI.',
      format:'This value needs a manual edit. Export the change for AI.',
      missed:'The page did not match the preview. Undo or export this change for AI.'},
    other:'No unique match on the page. Export the change for AI to check.',
    labels:['Fill','Text color','Font size','Weight','Line height','Tracking','Corners','Opacity','Border width','Border color','Border style','Stack','Position','Order','Width','Height','Horizontal offset','Vertical offset','Filter','Effects','Image','Text','Title','Font','Padding','Change']},
  zh:{edge:(kind,side)=>({top:'上',right:'右',bottom:'下',left:'左'})[side]+(kind==='padding'?'内距':'外距'),yes:'会写进去的',no:'写不进去的',new:'新建',notes:n=>`${n} 句留言会留着`,details:'查看详情',export:'导出改动单交给 AI',saved:(n,m)=>`写好 ${n} 处`+(m?`，还有 ${m} 处没写进去`:''),views:{wide:'宽屏',768:'平板',390:'手机'},
    failed:n=>n+' 处没生效或没能核实，请查看详情或退回。',
    reasons:{
      important:'页面把这条设置锁定了。请导出改动单，让 AI 改原来的设置。',
      inline:'这个值在所有尺寸下都固定了。请导出改动单，让 AI 按尺寸拆开。',
      head:'找不到可靠的位置来接入新文件。请导出改动单交给 AI。',
      view:'这项改动没法只用在这个尺寸。请导出改动单交给 AI。',
      format:'这个值需要手动调整。请导出改动单交给 AI。',
      missed:'重新打开后与预览不一致。可以退回，或导出改动单交给 AI。'},
    other:'没能在原稿里找到唯一对应的位置。请导出改动单让 AI 核对。',
    labels:['底色','文字颜色','字号','字重','行高','字距','圆角','透明度','边框粗细','边框颜色','边框样式','层级','定位','排列顺序','宽度','高度','横向移动','纵向移动','滤镜','效果','图片','文字','标题','字体','内距','改动']}
}
export function label(w,row){
  const names='background-color color font-size font-weight line-height letter-spacing border-radius opacity border-width border-color border-style z-index position order width height x y filter effects image text title font-family padding'.split(' ')
  const edge=/^(padding|margin)-(top|right|bottom|left)$/.exec(row.property)
  if(edge&&!row.variable)return w.edge(edge[1],edge[2])
  return row.variable||w.labels[names.indexOf(row.property.split('.')[0])]||(!row.label?.includes('-')&&row.label)||w.labels.at(-1)
}
// Computed colors arrive as rgb(); show the same notation as the editor fields.
export function readable(value){
  const rgb=/^rgb\((\d+), (\d+), (\d+)\)$/.exec(value)
  return rgb?'#'+rgb.slice(1).map(n=>Number(n).toString(16).padStart(2,'0')).join(''):value
}
