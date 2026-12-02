import {useEffect,useRef,useState} from 'react';
import {Box,Button,Dialog,DialogContent,DialogTitle,Divider,IconButton,InputAdornment,ListItemButton,Stack,TextField,Typography,CircularProgress} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import {useNavigate,useLocation} from 'react-router-dom';
import {useAuth} from '../context/AuthContext';
import api from '../api/axios';
import {homePath} from '../utils/portalRoles';
import {navigationEntries,recordSources,extractRows,normalizeSearch,searchAccess,searchPath} from '../utils/globalSearchCatalog';
export default function GlobalSearch(){
 const {user}=useAuth(),navigate=useNavigate(),location=useLocation();
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[records,setRecords]=useState([]),[busy,setBusy]=useState(false),[unavailable,setUnavailable]=useState(false),[selected,setSelected]=useState(0);
 const rowRefs=useRef([]);
 const canAdd=searchAccess(user,'leads:create');
 const go=path=>{setOpen(false);navigate(path);};
 const show=()=>{setQuery('');setRecords([]);setSelected(0);setOpen(true);};
 useEffect(()=>{const onKey=event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setOpen(v=>!v);return;}if(!event.altKey||event.ctrlKey||event.metaKey||/input|textarea|select/i.test(event.target.tagName)||event.target.isContentEditable)return;const k=event.key.toLowerCase();const path=k==='h'?homePath(user):k==='n'&&canAdd?searchPath(user,'/leads?create=true'):k==='l'&&searchAccess(user,'leads:view')?searchPath(user,'/leads'):k==='p'&&searchAccess(user,'projects:view')?searchPath(user,'/projects'):null;if(path){event.preventDefault();setOpen(false);navigate(path);}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[user,canAdd,navigate]);
 useEffect(()=>{setOpen(false);},[location.pathname]);
 useEffect(()=>{if(!open)return;const controller=new AbortController();let active=true;const q=query.trim();setRecords([]);setSelected(0);setUnavailable(false);if(q.length<2){setBusy(false);return()=>controller.abort();}setBusy(true);const timer=setTimeout(async()=>{const sources=recordSources(user);const outcomes=await Promise.allSettled(sources.map(async source=>{const response=await api.get(source.url,{params:{search:q,page:1,limit:6},timeout:10000,signal:controller.signal});return extractRows(response).slice(0,6).map(source.toResult);}));if(active){setRecords(outcomes.flatMap(result=>result.status==='fulfilled'?result.value:[]));setUnavailable(outcomes.some(result=>result.status==='rejected'&&!controller.signal.aborted));setBusy(false);}},250);return()=>{active=false;clearTimeout(timer);controller.abort();};},[query,open,user]);
 const terms=normalizeSearch(query).split(/\s+/).filter(Boolean);
 const pages=navigationEntries(user).filter(item=>terms.every(word=>normalizeSearch(`${item.title} ${item.keywords}`).includes(word)));
 const results=[...records,...pages];
 useEffect(()=>{rowRefs.current[selected]?.scrollIntoView({block:'nearest'});},[selected]);
 return <>
  <Stack direction="row" spacing={1} sx={{alignItems:'center',minWidth:{xs:canAdd?80:36,lg:0},flex:{xs:'0 0 auto',lg:'1 1 360px'},maxWidth:500,mx:{xs:0,lg:2}}}>
   <Button variant="outlined" aria-label="Search CRM" onClick={show} startIcon={<SearchIcon/>} sx={{color:'#64748B',borderColor:'#E2E8F0',bgcolor:'#F8FAFC',justifyContent:{xs:'center',lg:'flex-start'},minWidth:{xs:36,lg:180},flex:1,height:40,px:{xs:1,lg:1.5},whiteSpace:'nowrap'}}><Box component="span" sx={{display:{xs:'none',lg:'inline'},mr:'auto'}}>Search anything…</Box><Box component="kbd" sx={{display:{xs:'none',xl:'inline'},ml:2,fontSize:10}}>Ctrl K</Box></Button>
   {canAdd&&<Button variant="contained" onClick={()=>go(searchPath(user,'/leads?create=true'))} startIcon={<AddIcon/>} aria-label="Add lead" sx={{height:40,whiteSpace:'nowrap',minWidth:{xs:36,sm:104},px:{xs:1,sm:1.5},'& .MuiButton-startIcon':{mr:{xs:0,sm:0.75}}}}><Box component="span" sx={{display:{xs:'none',sm:'inline'}}}>Add Lead</Box></Button>}
  </Stack>
  <Dialog open={open} onClose={()=>setOpen(false)} fullWidth maxWidth="sm" slotProps={{paper:{sx:{borderRadius:3,overflow:'hidden',maxHeight:'85dvh'}},backdrop:{sx:{backdropFilter:'blur(4px)'}}}}>
   <DialogTitle sx={{p:2.5}}><Stack direction="row" alignItems="center" spacing={1.5}><Box sx={{p:1.2,bgcolor:'#FFF1E8',color:'primary.main',borderRadius:2,display:'flex'}}><SearchIcon/></Box><Box sx={{flex:1}}><Typography component="h2" fontWeight={800} fontSize={22}>Global search</Typography><Typography fontSize={12} color="text.secondary">Find records, pages and Settings across your workspace.</Typography></Box><IconButton aria-label="Close search" onClick={()=>setOpen(false)}><CloseIcon/></IconButton></Stack></DialogTitle>
   <Divider/><DialogContent sx={{p:2,display:'flex',flexDirection:'column',overflow:'hidden'}}>
    <TextField autoFocus fullWidth placeholder="Search name, phone, ID, integration…" value={query} onChange={event=>setQuery(event.target.value)} slotProps={{input:{startAdornment:<InputAdornment position="start"><SearchIcon/></InputAdornment>},htmlInput:{'aria-label':'Global search query','aria-controls':'crm-search-results','aria-activedescendant':results[selected]?`search-result-${selected}`:undefined}}} onKeyDown={event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();setSelected(i=>results.length?(i+(event.key==='ArrowDown'?1:-1)+results.length)%results.length:0);}if(event.key==='Enter'&&results[selected]){event.preventDefault();go(results[selected].path);}}}/>
    <Box id="crm-search-results" role="listbox" aria-label="Search results" sx={{overflowY:'auto',mt:1.5,minHeight:140,maxHeight:'48dvh'}}>
     {busy&&<Stack direction="row" spacing={1} sx={{p:1.5,alignItems:'center'}}><CircularProgress size={16}/><Typography fontSize={13}>Searching your workspace…</Typography></Stack>}
     {results.map((item,index)=><Box key={item.id}>{(index===0||results[index-1].kind!==item.kind)&&<Typography sx={{fontSize:10,fontWeight:800,color:'#64748B',textTransform:'uppercase',px:1.5,pt:1.5,pb:.5}}>{item.kind}</Typography>}<ListItemButton role="option" aria-selected={selected===index} id={`search-result-${index}`} ref={node=>rowRefs.current[index]=node} selected={selected===index} onMouseEnter={()=>setSelected(index)} onClick={()=>go(item.path)} sx={{borderRadius:2,px:1.5,py:1.2,gap:1.5,mb:.5,'&.Mui-selected':{bgcolor:'#FFF1E8'}}}><SearchIcon sx={{fontSize:18,color:'primary.main'}}/><Box sx={{flex:1,minWidth:0}}><Typography fontSize={13} fontWeight={700} sx={{overflowWrap:'anywhere'}}>{item.title}</Typography><Typography fontSize={11} color="text.secondary" sx={{overflowWrap:'anywhere'}}>{item.subtitle}</Typography></Box><ArrowForwardIcon sx={{fontSize:16,color:'#94A3B8'}}/></ListItemButton></Box>)}
     {!busy&&!results.length&&<Typography sx={{p:3,textAlign:'center',color:'text.secondary',fontSize:13}}>No matches found. Try a name, phone number, record ID or page name.</Typography>}
    </Box>{unavailable&&<Typography fontSize={11} color="text.secondary" sx={{mt:1}}>Some record categories could not be searched. Available results are shown.</Typography>}
   </DialogContent><Divider/><Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" sx={{px:2.5,py:1.5,bgcolor:'#F8FAFC',fontSize:10,color:'#64748B'}}><span>Ctrl K · Search</span>{canAdd&&<span>Alt N · Add lead</span>}<span>Alt H · Dashboard</span><span>↑ ↓ · Navigate</span><span>Enter · Open</span><span>Esc · Close</span></Stack>
  </Dialog>
 </>;
}
