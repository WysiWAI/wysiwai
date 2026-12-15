import {trText} from './locales/index.js'
import {make,btn,div} from './ui.js'

export function modal(ui,title,content,actions=[]){
  const dialog=make('dialog',{className:'prompt',ariaLabel:title})
  const close=()=>{dialog.close();dialog.remove()}
  const footer=div('actions',btn(actions.length?trText('dialogCancel'):trText('dialogClose'),close))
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
  const input=make('input',{ariaLabel:trText('dialogVersionName'),value})
  const dialog=modal(ui,trText('dialogNameThisVersion'),input,[[trText('dialogSaveVersion'),()=>{
    if(!input.value.trim()){input.focus();return false}
    return save(input.value.trim())
  }]])
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)dialog.querySelector('.primary').click()}
  input.select()
}
