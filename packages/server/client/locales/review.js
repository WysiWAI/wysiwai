export const words={
  en:{yes:'Will write',no:'Cannot write',new:'New file',notes:n=>`${n} note${n===1?'':'s'} will stay`,details:'Details',export:'Export changes for AI',saved:(n,m)=>`Wrote ${n} change${n===1?'':'s'}`+(m?`, ${m} still pending`:''),important:'An !important rule takes priority. Edit that rule.',inline:'An inline style takes priority. Move it into a media query.',head:'Add an explicit page head first.',other:'No unambiguous source. Export for manual editing.',
    labels:['Fill','Text color','Font size','Weight','Line height','Tracking','Corners','Opacity','Border width','Border color','Border style','Stack','Position','Order','Width','Height','Horizontal offset','Vertical offset','Filter','Effects','Image','Text','Title','Change']},
  zh:{yes:'会写进去的',no:'写不进去的',new:'新建',notes:n=>`${n} 句留言会留着`,details:'查看详情',export:'导出改动单交给 AI',saved:(n,m)=>`写好 ${n} 处`+(m?`，还有 ${m} 处没写进去`:''),important:'原样式用了 !important，请在原规则里修改。',inline:'行内样式优先，请把它移到对应的媒体查询里。',head:'请先补齐页面头部。',other:'找不到唯一的源码位置，请导出后交给 AI 核对。',
    labels:['底色','文字颜色','字号','字重','行高','字距','圆角','透明度','边框粗细','边框颜色','边框样式','层级','定位','排列顺序','宽度','高度','横向移动','纵向移动','滤镜','效果','图片','文字','标题','改动']}
}
export function label(w,row){
  const names='background-color color font-size font-weight line-height letter-spacing border-radius opacity border-width border-color border-style z-index position order width height x y filter effects image text title'.split(' ')
  return row.variable||w.labels[names.indexOf(row.property.split('.')[0])]||(!row.label?.includes('-')&&row.label)||w.labels.at(-1)
}
