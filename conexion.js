let token='', vence=0, hoja='', prueba=false, cliente
const permiso='https://www.googleapis.com/auth/drive.file'
const configurado=!!(CLIENTE&&PROYECTO&&CLAVE_PICKER)
function aviso(t){el('mensaje').textContent=t}
function salir(){location.reload()}
function abrirPanel(){
 el('portada').hidden=true
 el('panel').hidden=false
}
function demo(){
 prueba=true
 datos={gastos:[],reglas:{},limites:{},procesados:{},pendientes:[{id:'ejemplo',comercio:'Café de ejemplo',fecha:hoy(),moneda:'PEN',banco:'Otro',medio:'Efectivo',tarjeta:'No aplica',categoria:'Alimentación',monto:1800,verificado:true}]}
 version='demo'
 abrirPanel()
 document.querySelector('main').inert=false
 el('status').textContent='Prueba sin conexión a Sheets · Los cambios se borran al salir.'
 mostrar()
}
function inicio(){
 if(!configurado){aviso('Falta configurar Google. Puedes probar la interfaz con datos ficticios.');return}
 el('entrar').hidden=false
 for(const src of ['https://accounts.google.com/gsi/client','https://apis.google.com/js/api.js']){
  const s=document.createElement('script');s.src=src;s.onerror=()=>aviso('No se pudo conectar a Google. Revisa tu conexión.');document.head.appendChild(s)
 }
}
function conectar(){
 if(!window.google?.accounts?.oauth2||!window.gapi)return aviso('Espera a que cargue Google y vuelve a tocar el botón.')
 cliente=google.accounts.oauth2.initTokenClient({client_id:CLIENTE,scope:permiso,include_granted_scopes:false,
 error_callback:()=>aviso('Se cerró la ventana de Google. Puedes volver a intentarlo.'),
 callback:r=>{
  if(!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,permiso))return aviso('Google no autorizó el acceso al archivo.')
  token=r.access_token; vence=Date.now()+Number(r.expires_in)*1000-30000
  aviso('Selecciona Mi Bolsillo - Historial.')
  gapi.load('picker',()=> {
   const k=google.picker
   const vista=new k.DocsView(k.ViewId.SPREADSHEETS).setOwnedByMe(true).setQuery('Mi Bolsillo')
   new k.PickerBuilder().setAppId(PROYECTO).setDeveloperKey(CLAVE_PICKER).setOAuthToken(token).addView(vista).setTitle('Selecciona Mi Bolsillo - Historial').setCallback(d=>{
    if(d.action!==k.Action.PICKED)return
    hoja=d.docs[0].id
    enviar(null)
   }).build().setVisible(true)
  })
 }})
 cliente.requestAccessToken()
}
async function api(ruta,body){
 if(!token||Date.now()>=vence)throw Error('Sesión vencida. Sal y vuelve a entrar con Google.')
 const r=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(hoja)+'/values/'+ruta,{
  method:body?'PUT':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
 if(!r.ok)throw Error('Google Sheets respondió '+r.status+'. Comprueba la cuenta y los permisos.')
 return r.json()
}
function leer(f){
 if(f[0]?.[0]!=='Mi Bolsillo'||!f[0][1]||f[1]?.[12]!=='Datos')throw Error('La hoja seleccionada no tiene el formato de Mi Bolsillo.')
 const d={gastos:[],pendientes:[],reglas:Object.create(null),limites:Object.create(null),procesados:Object.create(null)}
 for(const a of f.slice(2)){
  if(!a.length)continue
  if(['Gasto','Pendiente'].includes(a[0])){
   const g=JSON.parse(a[12])
   if(!g.id||g.id!==a[11]||d.procesados[g.id])throw Error('Hay un movimiento inválido o repetido. Revisa la hoja.')
   d[a[0]==='Gasto'?'gastos':'pendientes'].push(g);d.procesados[g.id]=true
  }else if(['reglas','limites','procesados'].includes(a[0]))d[a[0]][a[1]]=a[2]
  else throw Error('Fila desconocida. Revisa la hoja.')
 }
 return d
}
function tabla(d,f,v){
 const t=[['Mi Bolsillo',v],f[1]],ids=new Set()
 for(const tipo of ['Gasto','Pendiente'])for(const g of d[tipo==='Gasto'?'gastos':'pendientes']){
  if(!g.id||ids.has(g.id))throw Error('Movimiento duplicado.')
  ids.add(g.id)
  t.push([tipo,g.fecha,g.comercio,g.banco,g.medio,g.tarjeta,g.categoria,g.moneda,g.monto/100,tipo==='Gasto'?g.mio/100:'',g.nota,g.id,JSON.stringify(g)])
 }
 for(const k of ['reglas','limites','procesados'])for(const [a,b] of Object.entries(d[k]))if(k!=='procesados'||!ids.has(a))t.push([k,a,b])
 while(t.length<f.length)t.push([])
 return t.map(a=>Array.from({length:13},(_,i)=>a[i]??''))
}
async function enviar(cambio){
 if(ocupado)return
 if(prueba){if(cambio)datos=cambio.datos;mostrar();return}
 ocupado=true
 const main=document.querySelector('main')
 main.inert=true
 el('entrar').disabled=true
 el('salir').disabled=true
 el('ensayo').disabled=true
 const msg=cambio?'Guardando…':'Consultando Sheets…'
 aviso(msg);el('status').textContent=msg
 try{
  const f=(await api('Registro!A1:M?valueRenderOption=UNFORMATTED_VALUE')).values||[]
  let d=leer(f),v=f[0][1]
  if(cambio){
   if(cambio.version!==v)throw Error('Hay cambios recientes. Pulsa Actualizar y repite tu edición.')
   const nueva=crypto.randomUUID(),values=tabla(cambio.datos,f,nueva)
   await api('Registro!A1:M'+values.length+'?valueInputOption=RAW',{values})
   v=nueva;d=cambio.datos
  }
  datos=d;version=v
  abrirPanel();mostrar();main.inert=false
  el('status').textContent='Sheets sincronizado · '+new Date().toLocaleTimeString('es-PE')
 }catch(e){
  version=''
  const msg=(cambio?'Guardado sin confirmar. ':'')+e.message
  aviso(msg);el('status').textContent=msg
  if(cambio)alert(msg)
 }finally{
  ocupado=false;el('entrar').disabled=false;el('salir').disabled=false;el('ensayo').disabled=false
 }
}
