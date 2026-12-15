import {css,elementRow} from './apply.js'
import {make,div,btn} from './ui.js'
import {modal} from './dialog.js'

const styles={
  'font-size':'字号','font-family':'字体','font-weight':'字重','font-style':'字形',
  'line-height':'行高','letter-spacing':'字距','text-align':'对齐',color:'颜色',
  'background-color':'背景色','border-radius':'圆角','box-shadow':'阴影',opacity:'不透明度'
}

export function commands(ctx){
  const {ui}=ctx
  function copy(){
    if(ctx.picked.length!==1)return ui.tell('选一个对象复制样式')
    const cs=css(ctx.picked[0])
    ui.copied=Object.keys(styles).map(k=>[k,cs.getPropertyValue(k)])
    ui.tell('已复制文字、背景色、圆角、阴影和不透明度')
  }
  function paste(){
    if(!ui.copied)return ui.tell('请先复制样式')
    if(!ctx.picked.length)return ui.tell('请选择要粘贴的对象')
    const edits=ctx.picked.flatMap(el=>{
      const cs=css(el)
      return ui.copied.filter(([k,v])=>v!==cs.getPropertyValue(k))
        .map(([k,v])=>elementRow(ctx.nodes.get(el),k,styles[k],cs.getPropertyValue(k),v))
    })
    if(edits.length)ctx.commit(edits,null,'粘贴样式')
    else ui.tell('样式已相同')
  }
  function key(e){
    if(e.key==='?'||e.shiftKey&&e.code==='Slash')return help(ui)
    if(!e.altKey||!(e.metaKey||e.ctrlKey))return false
    if(e.code==='KeyC')return copy()
    if(e.code==='KeyV')return paste()
    return false
  }
  return {key,menu:()=>ctx.picked.length?[['复制样式',copy],['粘贴样式',paste]]:[]}
}
function help(ui){
  const list=div('reference')
  for(const [label,keys] of [
    ['复制样式 / 粘贴样式','⌥⌘C / ⌥⌘V'],['撤销 / 重做','⌘Z / ⇧⌘Z'],
    ['编组 / 取消编组','⌘G / ⇧⌘G'],['同层全选 / 向外选一层','⌘A / Esc'],
    ['上移一层 / 下移一层','⌘] / ⌘['],['置于顶层 / 置于底层','⌥⌘] / ⌥⌘['],
    ['微调 / 十倍步进','方向键 / ⇧ 加方向键'],['横向 / 纵向分布','H / V'],
    ['测距 / 暂停吸附','按住 ⌥ / 按住 D'],['平移画布','空格拖动'],
    ['放大 / 缩小','⌘＋ / ⌘−'],['原大 / 适应画布','⌘0 / ⇧1'],
    ['以鼠标为中心缩放','⌘ 加滚轮'],['查看快捷键','?']
  ])list.append(make('span',{},label),make('kbd',{},keys))
  modal(ui,'快捷键速查',div('',list,make('p',{},'其他键盘用 Ctrl 代替 ⌘，用 Alt 代替 ⌥。')))
}
export function intro(ui){
  const key='wysiwai.intro'
  try{if(localStorage.getItem(key))return}catch{}
  const steps=[
    ['选一个对象','点画布或左栏的图层。按住上档键可以多选。'],
    ['试着微调','拖动蓝框里的对象，或在右栏左右拖「字号」。问号键可查快捷键。'],
    ['留住这版','在「版本」里保存试稿，选两份并排看，最后导出改动单。']
  ]
  const box=div('intro')
  ui.leftContent.after(box)
  function close(){
    box.remove()
    try{localStorage.setItem(key,'done')}catch{ui.tell('无法记住引导设置')}
  }
  function show(i){
    const end=i===2
    const next=btn(end?'知道了':'下一步',end?close:()=>show(i+1))
    const skip=btn('关闭引导',close)
    skip.textContent='×'
    box.replaceChildren(div('intro-title',make('strong',{},(i+1)+' / 3　'+steps[i][0]),skip),
      make('p',{},steps[i][1]),next)
  }
  show(0)
}
