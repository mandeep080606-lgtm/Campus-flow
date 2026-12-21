'use strict';
// CampusFlow secure demo backend (Node.js built-ins only).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'campusflow.json');
const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL = 8 * 60 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();
const LOGIN_MAX_ATTEMPTS = 8;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_LOCK_MS = 2 * 60 * 1000;

const seed = () => ({
  students: Array.from({ length: 30 }, (_, i) => ({ id: 'S' + String(i + 1).padStart(3, '0'), name: ['Aarav Shah','Anaya Patil','Ishaan Rao','Diya Kulkarni','Kabir Joshi','Myra Desai','Reyansh More','Sara Khan','Vivaan Mehta','Aditi Pawar'][i % 10] + (i > 9 ? ' ' + i : ''), email: `student${i + 1}@vit.edu` })),
  rooms: [{id:'R101',name:'Innovation Hall',capacity:80},{id:'R102',name:'Seminar Room A',capacity:35},{id:'R103',name:'Seminar Room B',capacity:25},{id:'R104',name:'Studio Lab',capacity:20}],
  events: [
    {id:'E01',name:'Tech Symposium',date:'2026-12-10',slot:'09:00',room:'R101',capacity:70,students:[1,2,3,4,5,6,7,8,9,10,11,12]},
    {id:'E02',name:'Design Sprint',date:'2026-12-10',slot:'09:00',room:'R102',capacity:30,students:[5,6,7,8,13,14,15,16]},
    {id:'E03',name:'Data Science Meetup',date:'2026-12-10',slot:'11:00',room:'R103',capacity:25,students:[1,2,17,18,19,20]},
    {id:'E04',name:'Robotics Workshop',date:'2026-12-11',slot:'09:00',room:'R104',capacity:20,students:[3,4,13,14,21,22]},
    {id:'E05',name:'Entrepreneurship Forum',date:'2026-12-11',slot:'11:00',room:'R101',capacity:70,students:[8,9,23,24,25,26]},
    {id:'E06',name:'Creative Expo',date:'2026-12-12',slot:'09:00',room:'R102',capacity:30,students:[2,6,10,15,27,28,29,30]}
  ]
});
const hash = (password, salt = crypto.randomBytes(16).toString('hex')) => ({ salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') });
const verify = (password, record) => {
  const actual = crypto.scryptSync(password, record.salt, 64);
  const expected = Buffer.from(record.hash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
};
function persist() { const temp=DB_FILE+'.tmp'; fs.writeFileSync(temp, JSON.stringify(store, null, 2), {mode:0o600}); fs.renameSync(temp, DB_FILE); }
fs.mkdirSync(DATA_DIR, { recursive: true });
let store;
if (fs.existsSync(DB_FILE)) store = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
else {
  const d = seed();
  store = { ...d, users: [], nextStudent: 31 };
  const addUser = (name,email,password,role,studentId=null) => store.users.push({id:crypto.randomUUID(),name,email:email.toLowerCase(),role,studentId,password:hash(password)});
  addUser('CampusFlow Admin',process.env.ADMIN_EMAIL||'admin@campusflow.local',process.env.ADMIN_PASSWORD||'Admin@12345','admin');
  addUser('Event Organizer',process.env.ORGANIZER_EMAIL||'organizer@campusflow.local',process.env.ORGANIZER_PASSWORD||'Organize@12345','organizer');
  addUser('Demo Student',process.env.STUDENT_EMAIL||'student@campusflow.local',process.env.STUDENT_PASSWORD||'Student@12345','student','S001');
  persist();
}
if (!store.users) store.users = [];
if (!store.nextStudent) store.nextStudent = store.students.length + 1;
if (process.env.NODE_ENV === 'production') {
  const required = ['ADMIN_EMAIL','ADMIN_PASSWORD','ORGANIZER_EMAIL','ORGANIZER_PASSWORD','STUDENT_EMAIL','STUDENT_PASSWORD'];
  const missing = required.filter(key => !process.env[key] || process.env[key].length < (key.endsWith('_PASSWORD') ? 12 : 5));
  if (missing.length) throw new Error(`Production setup requires valid environment variables: ${missing.join(', ')}`);
  if (store.users.some(u => u.email.endsWith('@campusflow.local'))) throw new Error('Remove the local demo data/ folder and restart with production environment variables.');
}

const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon'};
const send = (res,status,data,headers={}) => { res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}); res.end(JSON.stringify(data)); };
const readBody = req => new Promise((resolve,reject)=>{let raw='';req.on('data',c=>{raw+=c;if(raw.length>1e6){reject(new Error('Request too large'));req.destroy();}});req.on('end',()=>{try{resolve(raw?JSON.parse(raw):{});}catch{reject(new Error('Invalid JSON'));}});});
const cookie = req => Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim().split('=').map(decodeURIComponent)).filter(x=>x.length===2));
function currentUser(req) {
  const sid = cookie(req).cf_session;
  const session = sid && sessions.get(sid);
  if (!session || session.expires < Date.now()) { if (sid) sessions.delete(sid); return null; }
  session.expires = Date.now() + SESSION_TTL;
  return store.users.find(u=>u.id===session.userId) || null;
}
function requireRole(user, roles) { return !!user && roles.includes(user.role); }
function safeUser(u) { return {id:u.id,name:u.name,email:u.email,role:u.role,studentId:u.studentId}; }
function publicData(user) {
  const students = user.role === 'student' ? store.students.filter(s=>s.id===user.studentId).map(({id,name})=>({id,name})) : store.students;
  return {students,rooms:store.rooms,events:store.events,user:safeUser(user)};
}
const server = http.createServer(async (req,res)=>{
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);
  if (req.method === 'GET' && pathname === '/api/health') return send(res,200,{ok:true,service:'CampusFlow API'});
  if (pathname.startsWith('/api/')) {
    // Reject cross-origin browser writes. Same-origin UI requests carry Origin.
    if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) return send(res,403,{error:'Cross-origin request blocked.'});
    }
    if (req.method === 'OPTIONS') return send(res,204,{});
    try {
      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body=await readBody(req), email=String(body.email||'').trim().toLowerCase();
        const ip=req.socket.remoteAddress||'unknown';
        // Track attempts per IP + account so one user's mistakes do not lock
        // every account on the same campus/network. Expired windows reset cleanly.
        const attemptKey=`${ip}:${email}`;
        let attempts=loginAttempts.get(attemptKey)||{count:0,windowStart:Date.now(),until:0};
        const now=Date.now();
        if (now-attempts.windowStart>=LOGIN_WINDOW_MS) attempts={count:0,windowStart:now,until:0};
        if (attempts.until>now) {
          const retryAfter=Math.ceil((attempts.until-now)/1000);
          return send(res,429,{error:`Too many attempts. Please wait ${retryAfter} seconds and try again.`,retryAfter},{'Retry-After':String(retryAfter)});
        }
        const user=store.users.find(u=>u.email===email);
        if (!user || !user.password || typeof user.password.salt !== 'string' || typeof user.password.hash !== 'string' || !verify(String(body.password||''),user.password)) {
          attempts.count++;
          if(attempts.count>=LOGIN_MAX_ATTEMPTS) attempts.until=now+LOGIN_LOCK_MS;
          loginAttempts.set(attemptKey,attempts);
          return send(res,401,{error:'Invalid email or password.'});
        }
        loginAttempts.delete(attemptKey); const sid=crypto.randomBytes(32).toString('hex'); sessions.set(sid,{userId:user.id,expires:Date.now()+SESSION_TTL});
        return send(res,200,{user:safeUser(user)},{'Set-Cookie':`cf_session=${encodeURIComponent(sid)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL/1000}${process.env.NODE_ENV==='production'?'; Secure':''}`});
      }
      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const b=await readBody(req), name=String(b.name||'').trim(),email=String(b.email||'').trim().toLowerCase(),password=String(b.password||'');
        if(name.length<2||name.length>80||!/^\S+@\S+\.\S+$/.test(email)||password.length<10) return send(res,400,{error:'Enter a valid name/email and a password of at least 10 characters.'});
        if(store.users.some(u=>u.email===email)||store.students.some(s=>s.email.toLowerCase()===email))return send(res,409,{error:'An account or student record with this email already exists.'});
        const studentId='S'+String(store.nextStudent++).padStart(3,'0');store.students.push({id:studentId,name,email});
        const u={id:crypto.randomUUID(),name,email,role:'student',studentId,password:hash(password)};store.users.push(u);persist();
        const sid=crypto.randomBytes(32).toString('hex');sessions.set(sid,{userId:u.id,expires:Date.now()+SESSION_TTL});
        return send(res,201,{user:safeUser(u)},{'Set-Cookie':`cf_session=${encodeURIComponent(sid)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL/1000}${process.env.NODE_ENV==='production'?'; Secure':''}`});
      }
      if (req.method === 'POST' && pathname === '/api/auth/logout') { const sid=cookie(req).cf_session;if(sid)sessions.delete(sid);return send(res,200,{ok:true},{'Set-Cookie':'cf_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'}); }
      const user=currentUser(req);
      if (req.method==='GET' && pathname==='/api/auth/me') return user?send(res,200,{user:safeUser(user)}):send(res,401,{error:'Authentication required.'});
      if (!user) return send(res,401,{error:'Please sign in to continue.'});
      if (req.method==='GET' && pathname==='/api/data') return send(res,200,publicData(user));
      if (req.method==='POST' && pathname==='/api/students') {
        if(!requireRole(user,['admin']))return send(res,403,{error:'Admin permission required.'});
        const b=await readBody(req),name=String(b.name||'').trim(),email=String(b.email||'').trim().toLowerCase();
        if(name.length<2||!/^\S+@\S+\.\S+$/.test(email))return send(res,400,{error:'Enter a valid name and email.'});
        if(store.students.some(s=>s.email.toLowerCase()===email))return send(res,409,{error:'Student email already exists.'});
        const student={id:'S'+String(store.nextStudent++).padStart(3,'0'),name,email};store.students.push(student);persist();return send(res,201,{student});
      }
      const studentDelete=pathname.match(/^\/api\/students\/([^/]+)$/);
      if(req.method==='DELETE'&&studentDelete){if(!requireRole(user,['admin']))return send(res,403,{error:'Admin permission required.'});const id=studentDelete[1];store.students=store.students.filter(s=>s.id!==id);store.events.forEach(e=>e.students=e.students.filter(n=>n!==Number(id.slice(1))));store.users=store.users.filter(u=>u.studentId!==id);persist();return send(res,200,{ok:true});}
      if(req.method==='POST'&&pathname==='/api/events'){
        if(!requireRole(user,['admin','organizer']))return send(res,403,{error:'Organizer permission required.'});const b=await readBody(req),name=String(b.name||'').trim(),date=String(b.date||''),slot=String(b.slot||''),capacity=Number(b.capacity);
        if(name.length<2||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(slot)||!Number.isInteger(capacity)||capacity<1||capacity>10000)return send(res,400,{error:'Invalid event details.'});
        const event={id:'E'+crypto.randomBytes(3).toString('hex').toUpperCase(),name,date,slot,room:'Unassigned',capacity,students:[]};store.events.push(event);persist();return send(res,201,{event});
      }
      const eventDelete=pathname.match(/^\/api\/events\/([^/]+)$/);
      if(req.method==='DELETE'&&eventDelete){if(!requireRole(user,['admin','organizer']))return send(res,403,{error:'Organizer permission required.'});store.events=store.events.filter(e=>e.id!==eventDelete[1]);persist();return send(res,200,{ok:true});}
      const registration=pathname.match(/^\/api\/events\/([^/]+)\/register$/);
      if(req.method==='POST'&&registration){if(!requireRole(user,['admin','organizer','student']))return send(res,403,{error:'Not allowed.'});const e=store.events.find(x=>x.id===registration[1]);if(!e)return send(res,404,{error:'Event not found.'});const b=await readBody(req);let n;if(user.role==='student')n=Number(String(user.studentId).slice(1));else n=Number(b.studentNumber);if(!Number.isInteger(n)||!store.students.some(s=>Number(s.id.slice(1))===n))return send(res,400,{error:'Valid student record not found.'});if(e.students.includes(n))return send(res,409,{error:'Student is already registered.'});if(e.students.length>=e.capacity)return send(res,409,{error:'Event capacity reached.'});e.students.push(n);persist();return send(res,200,{event:e});}
      return send(res,404,{error:'API route not found.'});
    } catch(err) { console.error(err); return send(res,400,{error:err.message||'Request failed.'}); }
  }
  // Serve only browser assets. Never expose the database, server source, or project metadata.
  const requested=pathname==='/'?'/index.html':pathname;
  const isAllowed=requested==='/index.html'||requested.startsWith('/css/')||requested.startsWith('/js/')||requested.startsWith('/assets/');
  if(!isAllowed)return send(res,404,{error:'Not found'});
  const file=path.resolve(ROOT,'.'+requested);
  if(!file.startsWith(ROOT+path.sep))return send(res,403,{error:'Forbidden'});
  fs.readFile(file,(err,buf)=>{if(err){res.writeHead(404,{'Content-Type':'text/plain'});return res.end('Not found');}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Cache-Control':'no-cache'});res.end(buf);});
});
server.listen(PORT,()=>console.log(`CampusFlow running at http://localhost:${PORT}`));
