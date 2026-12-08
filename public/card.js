const message=document.querySelector('#detail-message');
const content=document.querySelector('#detail-content');
const frame=document.querySelector('#card-frame');
const fullscreenButton=document.querySelector('#fullscreen-button');
function safePath(value){return typeof value==='string'&&value.startsWith('flashcards/')&&!value.startsWith('/')&&!value.includes('..')?value:null;}
const slug=new URLSearchParams(location.search).get('id')||'';
if(!/^[a-z0-9][a-z0-9-]*$/.test(slug)){message.textContent='That flashcard could not be found.';}
else{fetch('flashcards/manifest.json',{cache:'no-store'}).then(response=>{if(!response.ok)throw new Error();return response.json();}).then(({cards=[]})=>{const card=Array.isArray(cards)?cards.find(item=>item.slug===slug):null;const htmlPath=card&&safePath(card.html);if(!card||!htmlPath)throw new Error();document.title=`${card.title} — Sumspace`;document.querySelector('#card-title').textContent=card.title;document.querySelector('#card-description').textContent=card.description;frame.src=htmlPath;message.classList.add('hidden');content.classList.remove('hidden');fullscreenButton.disabled=false;}).catch(()=>{message.textContent='That flashcard could not be found. Check the link or return to the collection.';});}
