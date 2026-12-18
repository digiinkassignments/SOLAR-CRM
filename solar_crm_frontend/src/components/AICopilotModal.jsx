import {useEffect} from 'react';
// Backward-compatible entry from existing lead actions; the retired Copilot
// never issues a second provider request outside SolOps AI controls.
export default function AICopilotModal({open,onClose,lead}){
 useEffect(()=>{if(open){window.dispatchEvent(new CustomEvent('solops-ai-open',{detail:{resource:'lead',id:Number(lead?.id)}}));onClose?.();}},[open,lead?.id,onClose]);
 return null;
}
