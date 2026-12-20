import {lazy,Suspense,useEffect,useState} from 'react';
import {useAuth} from '../../context/AuthContext';
const Workspace=lazy(()=>import('./Workspace'));
// Keep heavy charts/chat out of the normal CRM startup bundle. Once opened, the
// same component survives route changes and closed panels retain draft input.
function SessionHost(){const [mounted,setMounted]=useState(false),[initialContext,setInitialContext]=useState(null);useEffect(()=>{const show=e=>{setInitialContext(e.detail||null);setMounted(true);};window.addEventListener('solops-ai-open',show);return()=>window.removeEventListener('solops-ai-open',show);},[]);return mounted?<Suspense fallback={null}><Workspace initialContext={initialContext}/></Suspense>:null;}
// Unmount the entire private workspace on a tenant/account change. Late HTTP,
// speech and streamed callbacks then belong to an obsolete component instance,
// and no old conversation/draft can render in the next account's panel.
// A same-account access-token refresh intentionally preserves the conversation.
export default function SolopsAiHost(){const {user,token}=useAuth();return user&&token?<SessionHost key={String(user.client_id||'')+':'+String(user.id)}/>:null;}
