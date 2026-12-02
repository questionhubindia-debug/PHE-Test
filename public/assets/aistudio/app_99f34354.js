const pages=[...document.querySelectorAll('.page')], nav=[...document.querySelectorAll('.nav-item')];
const names={dashboard:'Dashboard',tests:'Test Series',practice:'Practice Questions',results:'Results & Analysis',profile:'My Profile',admin:'Admin Panel',instructions:'Exam Instructions',exam:'CBT Examination'};
function showPage(id){pages.forEach(p=>p.classList.toggle('active',p.id===id));nav.forEach(n=>n.classList.toggle('active',n.dataset.page===id));document.getElementById('pageCrumb').textContent=names[id]||id;document.getElementById('sidebar').classList.remove('open');window.scrollTo(0,0)}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.goto)));
document.getElementById('menuBtn').addEventListener('click',()=>document.getElementById('sidebar').classList.toggle('open'));
const toast=document.getElementById('toast');let toastTimer;function notify(msg){toast.textContent=msg;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),2600)}
document.getElementById('agree').addEventListener('change',e=>document.getElementById('beginExam').disabled=!e.target.checked);
document.getElementById('beginExam').addEventListener('click',()=>{showPage('exam');startTimer()});
document.getElementById('saveProfile').addEventListener('click',()=>{document.getElementById('profileMsg').textContent='Demo: profile changes are not connected to a database.';notify('Profile saved in prototype')});
document.getElementById('addExam').addEventListener('click',()=>notify('Exam creation form is a planned admin feature.'));
document.getElementById('importQuestions').addEventListener('click',()=>notify('Question import is a planned admin feature.'));
document.getElementById('downloadResult').addEventListener('click',()=>notify('Report download will be connected in the backend.'));
const sampleQuestions=[
 {q:'Which bone is located in the upper arm?',opts:['Femur','Humerus','Radius','Ulna'],correct:1},
 {q:'Which energy system is dominant during a short, maximal 100m sprint?',opts:['Aerobic system','ATP-PC system','Fat oxidation','Lactic recovery system'],correct:1},
 {q:'Which component of fitness is most directly associated with the ability to change direction quickly?',opts:['Flexibility','Agility','Static balance','Body composition'],correct:1},
 {q:'The principle of progressive overload means:',opts:['Training must always be easy','Workload is gradually increased','Rest is eliminated','Only one muscle is trained'],correct:1},
 {q:'Which plane divides the body into left and right portions?',opts:['Frontal plane','Transverse plane','Sagittal plane','Oblique plane'],correct:2},
 {q:'Which is an example of intrinsic motivation?',opts:['Playing for a trophy','Training to enjoy improvement','Training for prize money','Playing to avoid punishment'],correct:1},
 {q:'The primary function of red blood cells is to:',opts:['Fight infection','Transport oxygen','Produce hormones','Digest nutrients'],correct:1},
 {q:'Which training method is commonly used to improve aerobic endurance?',opts:['Continuous training','One-repetition maximum only','Passive stretching only','Reaction-only drills'],correct:0}
];
let current=0,answers={},reviews=new Set(),visited=new Set(),remaining=7200,timerInterval=null;
const total=100;
function statusOf(i){if(reviews.has(i))return 'review';if(answers[i]!==undefined)return 'answered';if(visited.has(i))return 'unanswered';return 'unseen'}
function renderPalette(){const el=document.getElementById('palette');el.innerHTML='';for(let i=0;i<total;i++){const b=document.createElement('button');b.textContent=i+1;b.className=statusOf(i)+(i===current?' current':'');b.addEventListener('click',()=>goQuestion(i));el.appendChild(b)}document.getElementById('answeredCount').textContent=Object.keys(answers).length+' answered';document.getElementById('reviewCount').textContent=reviews.size+' review'}
function goQuestion(i){current=Math.max(0,Math.min(total-1,i));visited.add(current);renderQuestion()}
function renderQuestion(){const q=sampleQuestions[current%sampleQuestions.length];document.getElementById('questionTitle').textContent='Question '+(current+1);document.getElementById('questionCount').textContent='Question '+(current+1)+' of '+total;document.getElementById('questionText').textContent=q.q;const options=document.getElementById('options');options.innerHTML='';q.opts.forEach((opt,j)=>{const label=document.createElement('label');label.className='option'+(answers[current]===j?' selected':'');label.innerHTML=`<input type="radio" name="answer" ${answers[current]===j?'checked':''}> <span>${String.fromCharCode(65+j)}. ${opt}</span>`;label.addEventListener('click',()=>{answers[current]=j;renderQuestion()});options.appendChild(label)});document.getElementById('markReview').textContent=reviews.has(current)?'★ Remove review':'☆ Mark for review';renderPalette()}
function startTimer(){if(timerInterval)return;timerInterval=setInterval(()=>{remaining--;const h=String(Math.floor(remaining/3600)).padStart(2,'0'),m=String(Math.floor((remaining%3600)/60)).padStart(2,'0'),s=String(remaining%60).padStart(2,'0');document.getElementById('timer').textContent=`${h}:${m}:${s}`;if(remaining<=0){clearInterval(timerInterval);submitExam(true)}},1000)}
document.getElementById('saveNext').addEventListener('click',()=>goQuestion(Math.min(total-1,current+1)));
document.getElementById('prevQuestion').addEventListener('click',()=>goQuestion(Math.max(0,current-1)));
document.getElementById('clearAnswer').addEventListener('click',()=>{delete answers[current];renderQuestion()});
document.getElementById('markReview').addEventListener('click',()=>{if(reviews.has(current))reviews.delete(current);else reviews.add(current);renderQuestion()});
function submitExam(auto=false){if(!auto&&!confirm('Are you sure you want to submit the examination?'))return;clearInterval(timerInterval);timerInterval=null;showPage('results');notify(auto?'Time is up. Demo test submitted.':'Demo test submitted. Result screen shows sample data.')}
document.getElementById('submitExam').addEventListener('click',()=>submitExam(false));
renderQuestion();
document.getElementById('testSearch').addEventListener('input',e=>{const val=e.target.value.toLowerCase();document.querySelectorAll('.test-card').forEach(c=>c.style.display=c.textContent.toLowerCase().includes(val)?'':'none')});
document.querySelectorAll('.filter').forEach(f=>f.addEventListener('click',()=>{document.querySelectorAll('.filter').forEach(x=>x.classList.remove('active'));f.classList.add('active');notify('Filter selected: '+f.textContent)}));
