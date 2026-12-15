import {make,btn,div} from './ui.js'

export function modal(ui,title,content,actions=[]){
  const dialog=make('dialog',{className:'prompt',ariaLabel:title})
  const close=()=>{dialog.close();dialog.remove()}
  const footer=div('actions',btn(actions.length?'取消':'关闭',close))
  for(const [label,action] of actions){
    const button=btn(label,()=>{if(action()!==false)close()})
    button.className='primary'
    footer.append(button)
  }
  dialog.append(make('h3',{},title),content,footer)
  dialog.onclose=()=>dialog.remove()
  ui.app.append(dialog)
  dialog.showModal()
  return dialog
}
export function confirmAction(ui,title,detail,label,fn){
  return modal(ui,title,make('p',{},detail),[[label,fn]])
}
export function nameDialog(ui,value,save){
  const input=make('input',{ariaLabel:'版本名称',value})
  const dialog=modal(ui,'给版本命名',input,[['保存版本',()=>{
    if(!input.value.trim()){input.focus();return false}
    return save(input.value.trim())
  }]])
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)dialog.querySelector('.primary').click()}
  input.select()
}
