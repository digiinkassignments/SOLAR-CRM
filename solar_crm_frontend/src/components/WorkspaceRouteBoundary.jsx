import {Component,Suspense,lazy as reactLazy,useEffect,useState} from 'react';
import {Alert,Box,Button,CircularProgress,Stack,Typography} from '@mui/material';
import {useLocation} from 'react-router-dom';
// A stalled optional route cannot leave the entire app waiting indefinitely.
export function lazy(load){return reactLazy(()=>{let timer;return Promise.race([load(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Workspace download timed out')),20000)})]).finally(()=>clearTimeout(timer));});}
export function WorkspaceLoading({fullscreen=false}){
 const [slow,setSlow]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setSlow(true),8000);return()=>clearTimeout(timer)},[]);
 return <Box role="status" aria-label="Loading page" sx={{minHeight:fullscreen?'65vh':240,display:'grid',placeItems:'center',p:3}}><Stack sx={{gap:1.5,alignItems:'center',maxWidth:380,textAlign:'center'}}><CircularProgress size={28}/><Typography sx={{fontSize:14,fontWeight:700}}>Loading page...</Typography><Typography sx={{fontSize:12,color:'text.secondary'}}>{slow?'This is taking longer than expected. Check your connection or reload this page.':'Your workspace will appear shortly.'}</Typography>{slow&&<Button variant="outlined" onClick={()=>window.location.reload()}>Reload page</Button>}</Stack></Box>;
}
class Boundary extends Component{
 state={error:false};
 static getDerivedStateFromError(){return {error:true};}
 componentDidCatch(error){console.error('Workspace failed to load:',error.name);}
 componentDidUpdate(prev){if(this.state.error&&prev.route!==this.props.route)this.setState({error:false});}
 render(){if(this.state.error)return <Box role="alert" sx={{p:{xs:2,sm:4},maxWidth:600,mx:'auto',my:3,border:'1px solid #E2E8F0',borderRadius:3,bgcolor:'#fff'}}><Typography sx={{fontWeight:800,fontSize:18,mb:1}}>This page could not load</Typography><Typography sx={{fontSize:13,color:'text.secondary',mb:2}}>The connection may have been interrupted, or a new CRM version is available. Your saved records are unchanged.</Typography><Button variant="contained" onClick={()=>window.location.reload()}>Reload page</Button></Box>;return this.props.children;}
}
export default function WorkspaceRouteBoundary({children,fullscreen=false}){const location=useLocation();return <Boundary route={location.pathname}><Suspense fallback={<WorkspaceLoading fullscreen={fullscreen}/>}>{children}</Suspense></Boundary>;}
