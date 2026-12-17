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
 if(guardado('miBolsilloHoja')){ // para pasar de la hoja de prueba a la real (o al revés)
  const b=document.createElement('button');b.id='cambiar';b.textContent='Usar otra hoja'
  b.onclick=()=>{guardado('miBolsilloHoja',null);hoja='';libro=base=null;b.remove();aviso('Listo. Toca «Conectar con Google» y elige la hoja que quieras usar.')}
  el('ensayo').after(b)
 }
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
// Para quien empieza de cero (por ejemplo, otra persona con su propia cuenta de Google):
// la app crea en SU Drive una hoja vacía con el formato correcto. Funciona también en el iPhone,
// y como la creó esta app, el permiso drive.file ya la cubre (no hace falta el selector).
async function crearHoja(){
 if(ocupado)return
 if(!token||Date.now()>=vence)return aviso('Sesión vencida. Toca «Conectar con Google» otra vez.')
 ocupado=true;aviso('Creando tu hoja…')
 try{
  const n=(t,filas,col)=>({properties:{title:t,gridProperties:{rowCount:1000,columnCount:col,frozenRowCount:t==='Registro'?2:1}},
   data:[{startRow:0,startColumn:0,rowData:filas.map(f=>({values:f.map(v=>typeof v==='number'?{userEnteredValue:{numberValue:v}}:{userEnteredValue:{stringValue:String(v)}})}))}]})
  const r=await fetch('https://sheets.googleapis.com/v4/spreadsheets',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({properties:{title:'Mi Bolsillo - Historial',locale:'es_PE',timeZone:'America/Lima'},
    sheets:[n('Registro',[['Mi Bolsillo',crypto.randomUUID(),ESQUEMA,0,0],CABECERA],13),n('Cambios',[COLUMNAS],5)]})})
  if(!r.ok)throw Error('Google no dejó crear la hoja ('+r.status+'). Vuelve a intentarlo.')
  hoja=(await r.json()).spreadsheetId
  guardado('miBolsilloHoja',hoja)
 }catch(e){ocupado=false;return aviso(e.message)}
 ocupado=false
 el('crear')?.remove();el('enlace')?.remove()
 enviar(null)
}
function botonCrear(){
 if(el('crear'))return
 const b=document.createElement('button');b.id='crear';b.textContent='Es mi primera vez: crear mi hoja'
 b.onclick=crearHoja;el('mensaje').after(b)
}
function elegirHoja(){
 botonEnlace();botonCrear()
 // En el iPhone (app instalada o Safari) el selector de Google falla: allí se pega el enlace.
 if(navigator.standalone||/iPhone|iPad|iPod/.test(navigator.userAgent)){aviso('¿Primera vez? Toca «Crear mi hoja». Si ya tienes una, toca «Pega su enlace».');return}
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
// ── Cuaderno de cambios (esquema 2) ──────────────────────────────────────────
// "Registro" es un resumen que solo reescribe esta app, de vez en cuando.
// "Cambios" es un cuaderno donde la app y el cartero de Gmail solo AÑADEN filas al final.
// El estado = resumen de Registro + las filas de Cambios que aún no están en el resumen.
// Repetir filas ya resumidas no hace daño: cada fila deja un movimiento en su último valor.
const ESQUEMA='Esquema 2',COMPACTAR=50
const CABECERA=['Estado','Fecha','Concepto','Banco','Medio','Tarjeta','Categoría','Moneda','Total','Mi parte','Comentario','ID','Datos']
const COLUMNAS=['Cuándo','Quién','Qué','Clave','Datos']
let libro=null,base=null,danados=0
const celdas=r=>encodeURIComponent(r)
async function api(ruta,{metodo='GET',cuerpo}={}){
 if(!token||Date.now()>=vence)throw Error('Sesión vencida. Toca Salir y vuelve a entrar con Google.')
 const r=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(hoja)+ruta,{
  method:metodo,cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:cuerpo?JSON.stringify(cuerpo):undefined})
 if((r.status===403||r.status===404)&&metodo==='GET'&&guardado('miBolsilloHoja')){guardado('miBolsilloHoja',null);hoja='';libro=base=null;setTimeout(elegirHoja,0);throw Error('Vuelve a elegir la hoja.')}
 if(r.status===401)throw Error('Sesión vencida. Toca Salir y vuelve a entrar con Google.')
 if(!r.ok)throw Error('Google Sheets respondió '+r.status+'. Comprueba la cuenta y los permisos.')
 return r.json()
}
const valores=r=>api('/values/'+celdas(r)+'?valueRenderOption=UNFORMATTED_VALUE').then(x=>x.values||[])
const escribir=(r,values)=>api('/values/'+celdas(r)+'?valueInputOption=RAW',{metodo:'PUT',cuerpo:{values}})
function marca(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'medium'}).format(new Date())}
function vacio(){return {gastos:[],pendientes:[],reglas:{},limites:{},procesados:{}}}
const clonar=d=>JSON.parse(JSON.stringify(d))
function leer(f){
 if(f[0]?.[0]!=='Mi Bolsillo'||!f[0][1]||f[1]?.[12]!=='Datos')throw Error('La hoja seleccionada no tiene el formato de Mi Bolsillo.')
 const d=vacio(),cuantas=f[0][2]===ESQUEMA?Number(f[0][4])||0:f.length-2
 for(const a of f.slice(2,2+cuantas)){
  if(!a.length||a.every(c=>c===''))continue
  if(['Gasto','Pendiente'].includes(a[0])){
   const g=JSON.parse(a[12])
   if(!g.id||g.id!==a[11]||d.procesados[g.id])throw Error('Hay un movimiento inválido o repetido. Revisa la hoja.')
   d[a[0]==='Gasto'?'gastos':'pendientes'].push(g);d.procesados[g.id]=true
  }else if(['reglas','limites','procesados'].includes(a[0]))d[a[0]][a[1]]=a[2]
  else throw Error('Fila desconocida. Revisa la hoja.')
 }
 return d
}
// Aplica una fila del cuaderno: [cuándo, quién, qué, clave, datos]
function aplicar(d,[,,que,clave,dato]){
 clave=String(clave??'')
 if(!clave)throw Error('Fila sin clave')
 const quitar=l=>{const i=l.findIndex(x=>x.id===clave);if(i>=0)l.splice(i,1)}
 if(que==='reglas'||que==='limites'){if(dato===''||dato==null)delete d[que][clave];else d[que][clave]=dato;return}
 if(que==='Visto'){d.procesados[clave]=true;return}
 if(que==='Borrar'){quitar(d.gastos);quitar(d.pendientes);d.procesados[clave]=true;return}
 if(que==='Correo'){ // aviso del cartero: solo si nunca se vio ese correo
  if(d.procesados[clave])return
  const g=JSON.parse(dato);if(g.id!==clave)throw Error('Aviso inválido')
  d.pendientes.push(g);d.procesados[clave]=true;return
 }
 if(que==='Gasto'||que==='Pendiente'){
  const g=JSON.parse(dato);if(g.id!==clave)throw Error('Movimiento inválido')
  const l=d[que==='Gasto'?'gastos':'pendientes'],i=l.findIndex(x=>x.id===clave)
  if(i>=0)l[i]=g;else{quitar(d.gastos);quitar(d.pendientes);l.unshift(g)}
  d.procesados[clave]=true;return
 }
 throw Error('Acción desconocida')
}
function registros(d){
 const m=new Map()
 for(const g of d.gastos)m.set(g.id,'Gasto\n'+JSON.stringify(g))
 for(const g of d.pendientes)m.set(g.id,'Pendiente\n'+JSON.stringify(g))
 return m
}
// Filas que convierten el estado «a» en «b». Solo lo que cambió.
function diferencias(a,b){
 const t=marca(),quien='app '+(/iPhone|iPad|iPod/.test(navigator.userAgent)?'iPhone':'PC'),filas=[],A=registros(a),B=registros(b)
 for(const g of [...b.gastos,...b.pendientes].reverse()){ // al revés: el último en entrar queda primero
  const r=B.get(g.id)
  if(A.get(g.id)!==r){const [que,j]=r.split('\n');filas.push([t,quien,que,g.id,j])}
 }
 for(const id of A.keys())if(!B.has(id))filas.push([t,quien,'Borrar',id,''])
 for(const id of Object.keys(b.procesados))if(!a.procesados[id]&&!A.has(id)&&!B.has(id))filas.push([t,quien,'Visto',id,''])
 for(const k of ['reglas','limites'])for(const c of new Set([...Object.keys(a[k]),...Object.keys(b[k])]))
  if(a[k][c]!==b[k][c])filas.push([t,quien,k,c,b[k][c]??''])
 return filas
}
function tabla(d,v,n,largo=0){
 const t=[['Mi Bolsillo',v,ESQUEMA,n,0],CABECERA],ids=new Set()
 for(const tipo of ['Gasto','Pendiente'])for(const g of d[tipo==='Gasto'?'gastos':'pendientes']){
  if(!g.id||ids.has(g.id))throw Error('Movimiento duplicado.')
  ids.add(g.id)
  t.push([tipo,g.fecha,g.comercio,g.banco,g.medio,g.tarjeta,g.categoria,g.moneda,g.monto/100,tipo==='Gasto'?g.mio/100:'',g.nota,g.id,JSON.stringify(g)])
 }
 for(const k of ['reglas','limites','procesados'])for(const [a,b] of Object.entries(d[k]))if(k!=='procesados'||!ids.has(a))t.push([k,a,b])
 t[0][4]=t.length-2
 while(t.length<largo)t.push([])
 return t.map(a=>Array.from({length:13},(_,i)=>a[i]??''))
}
async function hojas(){
 const r=await api('?fields='+encodeURIComponent('sheets(properties(sheetId,title,gridProperties(rowCount)))'))
 const h=Object.fromEntries((r.sheets||[]).map(s=>[s.properties.title,s.properties]))
 if(!h.Registro)throw Error('La hoja seleccionada no tiene el formato de Mi Bolsillo.')
 return {hoja,registro:h.Registro,cambios:!!h.Cambios}
}
// Una sola vez por hoja: crea el cuaderno "Cambios" y marca la versión del formato.
async function migrar(f){
 leer(f) // comprobar el formato antes de tocar nada
 if(!libro.cambios){
  try{
   await api(':batchUpdate',{metodo:'POST',cuerpo:{requests:[{addSheet:{properties:{title:'Cambios',gridProperties:{rowCount:1000,columnCount:5,frozenRowCount:1}}}}]}})
   await escribir('Cambios!A1:E1',[COLUMNAS])
  }catch(e){libro=await hojas();if(!libro.cambios)throw e}
  libro.cambios=true
 }
 let n=f.length;while(n>2&&!(f[n-1]||[]).some(c=>c!==''))n--
 await escribir('Registro!C1:E1',[[ESQUEMA,0,n-2]])
 f[0][2]=ESQUEMA;f[0][3]=0;f[0][4]=n-2
}
async function estado(){
 if(libro?.hoja!==hoja){libro=await hojas();base=null}
 const cab=(await valores('Registro!A1:E1'))[0]||[]
 if(!base||cab[2]!==ESQUEMA||base.v!==cab[1]||base.n!==Number(cab[3])){
  const f=await valores('Registro!A1:M')
  if(f[0]?.[2]!==ESQUEMA)await migrar(f)
  base={v:f[0][1],n:Number(f[0][3])||0,datos:leer(f),largo:f.length}
 }
 const c=await valores('Cambios!A'+(base.n+2)+':E'),d=clonar(base.datos)
 danados=0
 for(const fila of c){if(!fila.length)continue;try{aplicar(d,fila)}catch(e){danados++}}
 return {d,v:base.v+'+'+c.length,c:c.length}
}
// Pasa al resumen lo acumulado en el cuaderno. Si falla, no se pierde nada: sigue en Cambios.
async function compactar(r){
 const n=base.n+r.c,v=crypto.randomUUID(),t=tabla(r.d,v,n,base.largo)
 if(t.length>libro.registro.gridProperties.rowCount){
  const extra=t.length-libro.registro.gridProperties.rowCount+500
  await api(':batchUpdate',{metodo:'POST',cuerpo:{requests:[{appendDimension:{sheetId:libro.registro.sheetId,dimension:'ROWS',length:extra}}]}})
  libro.registro.gridProperties.rowCount+=extra
 }
 await escribir('Registro!A1:M'+t.length,t)
 base={v,n,datos:clonar(r.d),largo:t.length}
 r.v=v+'+0';r.c=0
}
const huellaDe=(d,id)=>registros(d).get(id)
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
  let r=await estado()
  if(cambio){
   const filas=diferencias(datos,cambio.datos)
   const choque=filas.some(([,,que,c])=>que==='reglas'||que==='limites'?datos[que][c]!==r.d[que][c]:que!=='Visto'&&huellaDe(datos,c)!==huellaDe(r.d,c))
   if(choque){
    datos=r.d;version=r.v;mostrar();main.inert=false
    throw Object.assign(Error('Ese movimiento cambió en otro aparato. Te muestro lo último: revísalo y vuelve a guardar.'),{fresco:true})
   }
   if(filas.length){
    await api('/values/'+celdas('Cambios!A:E')+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',{metodo:'POST',cuerpo:{values:filas}})
    r=await estado()
    const claves=new Set(filas.map(f=>f[3]))
    if(diferencias(r.d,cambio.datos).some(f=>claves.has(f[3])))throw Error('No pude confirmar que se guardó. Toca Actualizar y revisa.')
   }
  }
  if(r.c>=COMPACTAR)try{await compactar(r)}catch(e){console.warn('Resumen pendiente:',e.message)}
  datos=r.d;version=r.v
  abrirPanel();mostrar();main.inert=false
  el('status').textContent='Sheets sincronizado · '+new Date().toLocaleTimeString('es-PE')+(danados?' · '+danados+' cambio(s) no se pudieron leer':'')
 }catch(e){
  if(!e.fresco)version=''
  const msg=(cambio&&!e.fresco?'Guardado sin confirmar. ':'')+e.message
  aviso(msg);el('status').textContent=msg
  if(cambio)avisar(msg)
 }finally{
  ocupado=false;el('entrar').disabled=false;el('salir').disabled=false;el('ensayo').disabled=false
 }
}
