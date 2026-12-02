import {Stack,Typography} from '@mui/material';
export default function ActivityEventDetails({entry}){
 const fields=Array.isArray(entry.details)?entry.details:[];
 return fields.length?<Stack sx={{mt:1.5,p:1.5,bgcolor:'#F8FAFC',borderRadius:2,gap:1}}>{fields.map(({label,value})=><Stack key={label} direction={{xs:'column',sm:'row'}} sx={{gap:{xs:.25,sm:2},alignItems:'flex-start'}}><Typography variant="body2" sx={{fontWeight:700,minWidth:{sm:150}}}>{label}</Typography><Typography variant="body2" sx={{minWidth:0,overflowWrap:'anywhere',whiteSpace:'pre-wrap'}}>{value}</Typography></Stack>)}</Stack>:null;
}
