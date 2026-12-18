import {lazy,Suspense,useEffect,useState} from 'react';
const Workspace=lazy(()=>import('./Workspace'));
// Keep heavy charts/chat out of the normal CRM startup bundle. Once opened, the
// same component survives route changes and closed panels retain draft input.
export default function SolopsAiHost(){const [mounted,setMounted]=useState(false),[initialContext,setInitialContext]=useState(null);useEffect(()=>{const show=e=>{setInitialContext(e.detail||null);setMounted(true);};window.addEventListener('solops-ai-open',show);return()=>window.removeEventListener('solops-ai-open',show);},[]);return mounted?<Suspense fallback={null}><Workspace initialContext={initialContext}/></Suspense>:null;}
