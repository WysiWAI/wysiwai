import {trText} from './locales/index.js'
import {surface,parse,rules} from './effects/model.js'
import {selector} from './recognize/layers.js'
import {css,elementRow} from './apply.js'
import {make,div,btn} from './ui.js'
import {modal} from './dialog.js'

const styles=()=>({
  'font-size':trText('arrangeFontSize'),'font-family':trText('commandsFont'),'font-weight':trText('commandsWeight'),'font-style':trText('commandsStyle'),
  'line-height':trText('commandsLineHeight'),'letter-spacing':trText('commandsTracking'),'text-align':trText('commandsAlign'),color:trText('commandsColor'),
  'background-color':trText('commandsFill'),'border-radius':trText('commandsRadius'),'box-shadow':trText('commandsShadow'),opacity:trText('commandsOpacity')
})

export function commands(ctx){
  const {ui}=ctx
  let source=null
  function copy(){
    if(ctx.picked.length!==1)return ui.tell(trText('commandsSelectOneObjectTo'))
    const cs=css(ctx.picked[0])
    const el=ctx.picked[0]
    const view=surface(el,ctx.config)
    const row=ctx.draft.rows.find(r=>r.property==='effects'&&r.selector===selector(el))
    ui.copiedEffects=row?JSON.parse(row.to):{mode:view.mode,list:parse(view.cs,view.mode)}
    ui.copied=Object.keys(styles()).filter(k=>k!=='box-shadow'||!ui.copiedEffects.list).map(k=>[k,cs.getPropertyValue(k)])
    ui.tell(trText('commandsCopiedTextStylesFill'))
  }
  function paste(){
    if(!ui.copied)return ui.tell(trText('commandsCopyStylesFirst'))
    if(!ctx.picked.length)return ui.tell(trText('commandsSelectAPasteTarget'))
    const edits=ctx.picked.flatMap(el=>{
      const cs=css(el)
      const changes=ui.copied.filter(([k,v])=>v!==cs.getPropertyValue(k))
        .map(([k,v])=>elementRow(ctx.nodes.get(el),k,styles()[k],cs.getPropertyValue(k),v))
      const view=surface(el,ctx.config)
      const data=ui.copiedEffects
      const original=parse(view.cs,view.mode)
      if(data?.list&&original&&view.mode===data.mode&&JSON.stringify(original)!==JSON.stringify(data.list)){
        const before=JSON.stringify({mode:view.mode,list:original})
        const edit=elementRow(ctx.nodes.get(el),'effects',trText('fxLabel'),before,JSON.stringify(data))
        changes.push({...edit,tag:el.localName,styleValues:rules(data,view.cs),layer:view.placement})
      }
      return changes
    })
    if(edits.length)ctx.commit(edits,null,trText('commandsPasteStyle'))
    else ui.tell(trText('commandsStylesMatch'))
  }
  function brush(){
    if(drop())return
    copy()
    if(ctx.picked.length!==1)return
    source=ctx.picked[0]
    ctx.props.select()
    ui.tell(trText('commandsBrushHint'))
  }
  function drop(){
    if(!source)return false
    source=null
    ctx.props.select()
    return true
  }
  function take(units){
    if(!source||units.some(n=>n.el===source))return
    source=null
    return paste
  }
  function brushButton(){
    const button=btn(trText('commandsCopyStyle'),brush,'brush',false)
    button.className='style-brush'
    button.setAttribute('aria-pressed',String(!!source))
    return button
  }
  function key(e){
    if(e.key==='?'||e.shiftKey&&e.code==='Slash')return help(ui)
    if(!e.altKey||!(e.metaKey||e.ctrlKey))return false
    if(e.code==='KeyC')return copy()
    if(e.code==='KeyV')return paste()
    return false
  }
  return {key,drop,take,brushButton,menu:()=>ctx.picked.length?[[trText('commandsCopyStyle'),copy],[trText('commandsPasteStyle'),paste]]:[]}
}
function help(ui){
  const list=div('reference')
  for(const [label,keys] of [
    [trText('commandsEditText'),'↵'],[trText('commandsCopyPasteStyle'),'⌥⌘C / ⌥⌘V'],[trText('commandsUndoRedo'),'⌘Z / ⇧⌘Z'],
    [trText('commandsGroupUngroup'),'⌘G / ⇧⌘G'],[trText('commandsSelectSiblingsParent'),'⌘A / Esc'],
    [trText('commandsRaiseLower'),'⌘] / ⌘['],[trText('commandsToFrontBack'),'⌥⌘] / ⌥⌘['],
    [trText('commandsNudgeLargeStep'),trText('commandsArrowsShiftArrows')],[trText('commandsDistributeHorizontallyVertically'),'H / V'],
    [trText('commandsMeasurePauseSnapping'),trText('commandsHoldHoldD')],[trText('commandsPanCanvas'),trText('commandsSpaceDrag')],
    [trText('commandsZoomInOut'),'⌘＋ / ⌘−'],[trText('commandsActualSizeFit'),'⌘0 / ⇧1'],
    [trText('commandsZoomAroundPointer'),trText('commandsWheel')],[trText('commandsShowShortcuts'),'?']
  ])list.append(make('span',{},label),make('kbd',{},keys))
  modal(ui,trText('commandsKeyboardShortcuts'),div('',list,make('p',{},trText('commandsUseCtrlForAnd'))))
}
export function intro(ui){
  const key='wysiwai.intro'
  try{if(localStorage.getItem(key))return}catch{}
  const steps=[
    [trText('commandsSelectAnObject'),trText('commandsClickALayerOr')],
    [trText('commandsFineTune'),trText('commandsDragASelectionOr')],
    [trText('commandsSaveADraft'),trText('commandsSaveVersionsCompareSide')]
  ]
  const box=div('intro')
  ui.leftContent.after(box)
  function close(){
    box.remove()
    try{localStorage.setItem(key,'done')}catch{ui.tell(trText('commandsCouldNotSaveTour'))}
  }
  function show(i){
    const end=i===2
    const next=btn(end?trText('commandsDone'):trText('commandsNext'),end?close:()=>show(i+1))
    const skip=btn(trText('commandsCloseTour'),close,'close',false)
    box.replaceChildren(div('intro-title',make('strong',{},(i+1)+' / 3　'+steps[i][0]),skip),
      make('p',{},steps[i][1]),next)
  }
  show(0)
  try{localStorage.setItem(key,'shown')}catch{ui.tell(trText('commandsCouldNotSaveTour'))}
}
