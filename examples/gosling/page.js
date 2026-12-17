// A small working shop: search, sections, slides, a drawer for each order, and a cart.
const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)]
const words=JSON.parse($('#words').textContent)
const say=(key,values={})=>words[key].replace(/\{(\w+)\}/g,(_,k)=>values[k])
const sum=n=>words.currency+n.toFixed(words.digits)
const money=n=>n?sum(n):words.free
const goods=Object.fromEntries($$('article').map(a=>[a.id,{
  name:a.querySelector('h3').textContent.trim(),
  price:parseFloat(a.querySelector('b').textContent.replace(/[^\d.]/g,''))||0,
  photo:a.querySelector('img').src,
  drink:/coffee|tea/.test(a.dataset.kind)
}]))

const cart=[{id:'goose',how:[$('[name=size]:checked').value,$('#milk').value].join(' · '),n:1},{id:'cookie',how:'',n:1}]
function stepper(box,change){
  const [less,more]=box.querySelectorAll('button')
  less.onclick=()=>change(-1)
  more.onclick=()=>change(1)
}
function draw(){
  const n=cart.reduce((all,x)=>all+x.n,0)
  const total=sum(cart.reduce((all,x)=>all+x.n*goods[x.id].price,0))
  $('#count').textContent=n
  $('#sum').textContent=`${n===1?say('item'):say('items',{n})} · ${total}`
  $('#total').textContent=total
  $('#lines').replaceChildren(...cart.map(x=>{
    const row=$('#line').content.cloneNode(true).firstElementChild
    row.firstElementChild.append(goods[x.id].name)
    if(x.how)row.firstElementChild.append(Object.assign(document.createElement('small'),{textContent:x.how}))
    row.querySelector('.step span').textContent=x.n
    row.lastElementChild.textContent=money(x.n*goods[x.id].price)
    stepper(row.querySelector('.step'),k=>{
      x.n+=k
      if(!x.n)cart.splice(cart.indexOf(x),1)
      $('#done').textContent=''
      draw()
    })
    return row
  }))
}

let choice,many=1
for(const b of $$('[data-make]'))b.onclick=()=>{
  choice=b.dataset.make
  many=1
  $('#many').textContent=many
  $('#make-name').textContent=goods[choice].name
  $('#make-photo').src=goods[choice].photo
  $('.drink').hidden=!goods[choice].drink
  $('#make').returnValue=''
  $('#make').showModal()
}
stepper($('#make .step'),k=>{many=Math.max(1,many+k);$('#many').textContent=many})
$('#make').onclose=()=>{
  if($('#make').returnValue!=='yes')return
  const who=$('#who').value.trim()
  const how=goods[choice].drink?[$('[name=size]:checked').value,$('#milk').value,$('#shot').checked&&say('shot'),who&&say('forWho',{who})].filter(Boolean).join(' · '):''
  const same=cart.find(x=>x.id===choice&&x.how===how)
  if(same)same.n+=many
  else cart.push({id:choice,how,n:many})
  $('#done').textContent=''
  draw()
}
$('#view').onclick=()=>$('#cart').showModal()
$('#pay').onclick=()=>$('#done').textContent=cart.length?say('thanks',{who:$('#who').value.trim()||words.guest}):say('empty')
for(const d of $$('dialog'))d.onclick=e=>{if(e.target===d)d.close()}

let kind='popular'
function filter(){
  const q=$('#find-box').value.trim().toLowerCase()
  for(const a of $$('article'))a.hidden=q?!a.textContent.toLowerCase().includes(q):!a.dataset.kind.split(' ').includes(kind)
  for(const b of $$('.kinds button'))b.setAttribute('aria-pressed',!q&&b.dataset.kind===kind)
  $('#none').hidden=$$('article').some(a=>!a.hidden)
}
for(const b of $$('.kinds button'))b.onclick=()=>{kind=b.dataset.kind;$('#find-box').value='';filter()}
$('#find-box').oninput=filter

$$('.dots button').forEach((dot,i,dots)=>dot.onclick=()=>{
  $$('.slide').forEach((s,j)=>s.classList.toggle('on',i===j))
  dots.forEach((d,j)=>d.setAttribute('aria-current',i===j))
})
$('#bell').onclick=()=>{
  const show=$('#news').hidden
  $('#news').hidden=!show
  $('#bell').setAttribute('aria-expanded',show)
  $('#bell i').hidden=true
}
draw()
