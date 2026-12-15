let token='', vence=0, hoja='', prueba=false
const permiso='https://www.googleapis.com/auth/drive.file'
const configurado=!!(CLIENTE&&PROYECTO&&CLAVE_PICKER)
function aviso(t){el('mensaje').textContent=t}
function salir(){
 const t=token;token='';vence=0
 const fin=()=>location.replace(location.pathname)
 if(t)fetch('https://oauth2.googleapis.com/revoke?token='+encodeURIComponent(t),{method:'POST'}).finally(fin);else fin()
}
function abrirPanel(){
 el('portada').hidden=true
 el('panel').hidden=false
}
function demo(){
 prueba=true
 datos={gastos:[],reglas:{},limites:{},procesados:{},pendientes:[{id:'ejemplo',comercio:'Café de ejemplo',fecha:hoy(),moneda:'PEN',banco:'Otro',medio:'Efectivo',tarjeta:'No aplica',categoria:'Comida fuera de casa',monto:1800,verificado:true}]}
 version='demo'
 abrirPanel()
 document.querySelector('main').inert=false
 el('status').textContent='Prueba sin conexión a Sheets · Los cambios se borran al salir.'
 mostrar()
}
// Entrada por redirección: la página va a Google y Google la devuelve aquí.
// Funciona dentro de la app instalada en el iPhone, donde la ventana emergente falla.
function guardado(k,v){try{if(v===undefined)return localStorage.getItem(k)||'';if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return ''}}
function volverDeGoogle(){
 if(!location.hash.includes('state='))return false
 const r=new URLSearchParams(location.hash.slice(1)),esperado=guardado('miBolsilloEstado')
 guardado('miBolsilloEstado',null)
 history.replaceState(null,'',location.pathname+location.search)
 if(!esperado||r.get('state')!==esperado){aviso('La respuesta de Google no coincide. Vuelve a intentarlo.');return true}
 if(r.get('error')){aviso(r.get('error')==='access_denied'?'No se dio permiso. Puedes volver a intentarlo.':'Google respondió: '+r.get('error'));return true}
 if(!r.get('access_token')||!(r.get('scope')||'').split(' ').includes(permiso)){aviso('Google no autorizó el acceso al archivo.');return true}
 token=r.get('access_token');vence=Date.now()+Number(r.get('expires_in')||3600)*1000-30000
 hoja=guardado('miBolsilloHoja')
 if(hoja)enviar(null);else elegirHoja()
 return true
}
function inicio(){
 if(!configurado){aviso('Falta configurar Google. Puedes probar la interfaz con datos ficticios.');return}
 el('entrar').hidden=false
 const s=document.createElement('script');s.src='https://apis.google.com/js/api.js';s.onerror=()=>aviso('No se pudo conectar a Google. Revisa tu conexión.');document.head.appendChild(s)
 volverDeGoogle()
}
function conectar(){
 const estado=crypto.randomUUID()
 guardado('miBolsilloEstado',estado)
 const q=new URLSearchParams({client_id:CLIENTE,redirect_uri:location.origin+location.pathname.replace(/index\.html$/,''),response_type:'token',scope:permiso,include_granted_scopes:'false',state:estado})
 location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+q)
}
function pegarEnlace(){
 // Ventana nativa a propósito: la ventana propia vive dentro del panel (oculto aquí) y limita a 45 caracteres.
 const t=prompt('Pega el enlace de tu hoja de Mi Bolsillo (el que copias desde Google Drive):')||''
 const m=t.match(/\/d\/([\w-]{20,})/)||t.trim().match(/^([\w-]{20,})$/)
 if(!m)return aviso('Ese enlace no parece de una hoja de Google. Vuelve a intentarlo.')
 hoja=m[1];guardado('miBolsilloHoja',hoja);enviar(null)
}
function botonEnlace(){
 if(el('enlace'))return
 const b=document.createElement('button');b.id='enlace';b.textContent='¿No aparece tu hoja? Pega su enlace'
 b.onclick=pegarEnlace;el('mensaje').after(b)
}
function elegirHoja(){
 botonEnlace()
 // En el iPhone (app instalada o Safari) el selector de Google falla: allí se pega el enlace.
 if(navigator.standalone||/iPhone|iPad|iPod/.test(navigator.userAgent)){aviso('Toca «Pega su enlace» y pega el enlace de tu hoja.');return}
 if(!window.gapi){aviso('Cargando Google…');return setTimeout(elegirHoja,500)}
 aviso('Elige tu hoja de Mi Bolsillo.')
 gapi.load('picker',()=>{
  const k=google.picker
  const vista=new k.DocsView(k.ViewId.SPREADSHEETS).setOwnedByMe(true).setQuery('Mi Bolsillo')
  new k.PickerBuilder().setAppId(PROYECTO).setDeveloperKey(CLAVE_PICKER).setOAuthToken(token).addView(vista).setTitle('Elige tu hoja de Mi Bolsillo').setCallback(d=>{
   if(d.action!==k.Action.PICKED)return
   hoja=d.docs[0].id
   guardado('miBolsilloHoja',hoja)
   enviar(null)
  }).build().setVisible(true)
 })
}
async function api(ruta,body){
 if(!token||Date.now()>=vence)throw Error('Sesión vencida. Sal y vuelve a entrar con Google.')
 const r=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(hoja)+'/values/'+ruta,{
  method:body?'PUT':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
 if((r.status===403||r.status===404)&&!body&&guardado('miBolsilloHoja')){guardado('miBolsilloHoja',null);hoja='';setTimeout(elegirHoja,0);throw Error('Vuelve a elegir la hoja.')}
 if(r.status===401)throw Error('Sesión vencida. Toca Salir y vuelve a entrar con Google.')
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
  if(cambio)avisar(msg)
 }finally{
  ocupado=false;el('entrar').disabled=false;el('salir').disabled=false;el('ensayo').disabled=false
 }
}
