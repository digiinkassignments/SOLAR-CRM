import {lazy,Suspense,useState,Component} from 'react';
import {Fab,Alert} from '@mui/material';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import {useAuth} from '../context/AuthContext';
import {useLocation} from 'react-router-dom';
const Assistant=lazy(()=>import('./CrmAssistant'));
class AssistantBoundary extends Component{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?<Alert severity="info" sx={{position:'fixed',bottom:24,right:24,zIndex:1200,maxWidth:320}}>Reload this page to load the updated assistant.</Alert>:this.props.children;}
}
export default function CrmAssistantLauncher(){
 const {user}=useAuth(),location=useLocation();
 const [opened,setOpened]=useState(false);
 const allowed=user&&[1,2,3].includes(Number(user.role_id))&&!['/login','/enquire','/forgot-password','/reset-password'].some(p=>location.pathname.startsWith(p));
 if(!allowed)return null;
 const button=<Fab variant="extended" aria-label="Open CRM AI assistant" onClick={()=>setOpened(true)} sx={{position:'fixed',right:{xs:16,md:24},bottom:'calc(24px + env(safe-area-inset-bottom, 0px))',zIndex:1100,bgcolor:'#C2410C',color:'#fff',border:'1px solid #FED7AA',gap:1,textTransform:'none',fontWeight:700,'&:hover':{bgcolor:'#9A3412'}}}><AutoAwesomeOutlined/>CRM AI</Fab>;
 return opened?<AssistantBoundary><Suspense fallback={button}><Assistant initialOpen/></Suspense></AssistantBoundary>:button;
}
