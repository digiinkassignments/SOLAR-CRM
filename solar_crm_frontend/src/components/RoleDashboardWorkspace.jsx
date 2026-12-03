import CalendarWorkspace from "../pages/Calendar/CalendarWorkspace";
import {useMemo} from 'react';
import {Box} from '@mui/material';
import {ThemeProvider,createTheme,useTheme} from '@mui/material/styles';

// A shared presentation layer; each dashboard retains its own scoped API and actions.
export default function RoleDashboardWorkspace({children}) {
 const parent=useTheme();
 const theme=useMemo(()=>createTheme(parent,{components:{
  MuiButton:{defaultProps:{variant:'outlined',disableElevation:true},styleOverrides:{root:{border:'1px solid #CBD5E1',borderRadius:8,textTransform:'none',fontSize:'.8rem',fontWeight:650,minHeight:38,height:'auto',padding:'7px 13px',lineHeight:1.5,whiteSpace:'normal',boxShadow:'none'},containedPrimary:{borderColor:parent.palette.primary.main}}},
  MuiIconButton:{styleOverrides:{root:{border:'1px solid #E2E8F0',borderRadius:8}}},
  MuiPaper:{styleOverrides:{root:{backgroundImage:'none'},outlined:{borderColor:'#E2E8F0',borderRadius:14}}},
  MuiTab:{styleOverrides:{root:{textTransform:'none',fontWeight:650,minHeight:44,fontSize:'.84rem'}}},
  MuiTableCell:{styleOverrides:{head:{fontWeight:750,fontSize:'.72rem',backgroundColor:'#F8FAFC',color:'#475569'},body:{fontSize:'.8rem',borderColor:'#EEF2F6'}}},
  MuiAlert:{styleOverrides:{root:{borderRadius:10},message:{minWidth:0,overflowWrap:'anywhere'}}},
 }}),[parent]);
 return <ThemeProvider theme={theme}><Box className="role-dashboard" sx={{width:'100%',minWidth:0,maxWidth:1600,mx:'auto','& .MuiPaper-root,& .MuiCard-root,& .MuiGrid-root':{minWidth:0},'& .MuiTypography-root':{overflowWrap:'anywhere',fontVariantNumeric:'tabular-nums'},'& .MuiStack-root':{minWidth:0},'& .MuiTableContainer-root':{maxWidth:'100%',overflowX:'auto'},'& .MuiTablePagination-toolbar':{flexWrap:'wrap'},'& .MuiTypography-h6':{fontSize:'1rem',fontWeight:750},'& .MuiButton-root':{maxWidth:'100%'},'@media(max-width:600px)':{'& .MuiStack-root':{flexWrap:'wrap'}},'@media(prefers-reduced-motion:reduce)':{'& *':{animation:'none !important',transition:'none !important'}}}}>{children}<Box sx={{px:{xs:2,md:3},pb:3,mt:3}}><CalendarWorkspace compact /></Box></Box></ThemeProvider>;
}
