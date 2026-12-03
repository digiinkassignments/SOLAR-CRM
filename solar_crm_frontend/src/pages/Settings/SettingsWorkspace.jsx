import {uiColors} from '../../theme/tokens';
import {useMemo} from 'react';
import {ThemeProvider,createTheme,useTheme} from '@mui/material/styles';

// Local defaults also reach settings dialogs rendered through portals.
export default function SettingsWorkspace({children}) {
 const parent=useTheme();
 const theme=useMemo(()=>createTheme(parent,{palette:{primary:{main:uiColors.primary,dark:uiColors.primaryDark},secondary:{main:'#7C3AED'},success:{main:'#059669'},info:{main:'#0284C7'}},components:{
  MuiButton:{defaultProps:{variant:'outlined',disableElevation:true},styleOverrides:{root:{textTransform:'none',fontWeight:650,borderRadius:9,minHeight:40,padding:'8px 15px',lineHeight:1.35},outlined:{borderColor:uiColors.primary+'55',color:uiColors.primary,'&:hover':{borderColor:uiColors.primary,backgroundColor:uiColors.primarySoft}},contained:{backgroundColor:uiColors.primary,color:'#fff','&:hover':{backgroundColor:uiColors.primaryDark}}}},
  MuiIconButton:{styleOverrides:{root:{border:'1px solid #E2E8F0',borderRadius:8,padding:8}}},
  MuiPaper:{styleOverrides:{root:{backgroundImage:'none',borderColor:'#E2E8F0'},rounded:{borderRadius:14}}},
  MuiTypography:{styleOverrides:{h6:{fontSize:'1rem',fontWeight:750,color:'#0F172A'},body2:{fontSize:'.84rem',lineHeight:1.65},caption:{fontSize:'.75rem',lineHeight:1.5}}},
  MuiAlert:{styleOverrides:{root:{borderRadius:10,border:'1px solid #E0EDF7'},message:{fontSize:'.82rem',lineHeight:1.6}}},
  MuiTextField:{defaultProps:{size:'small'}},
  MuiOutlinedInput:{styleOverrides:{root:{borderRadius:9,minHeight:44,fontSize:'.875rem',backgroundColor:'#fff'},notchedOutline:{borderColor:'#CBD5E1'}}},
  MuiDialog:{styleOverrides:{paper:{margin:16,maxHeight:'calc(100% - 32px)',width:'calc(100% - 32px)',borderRadius:16}}},
  MuiDialogTitle:{styleOverrides:{root:{fontSize:'1.1rem',fontWeight:750,padding:'20px 24px',borderBottom:'1px solid #E2E8F0'}}},
  MuiDialogContent:{styleOverrides:{root:{padding:24,'&.MuiDialogContent-root':{paddingTop:24}}}},
  MuiDialogActions:{styleOverrides:{root:{padding:'16px 24px',gap:8,flexWrap:'wrap',borderTop:'1px solid #E2E8F0'}}},
 } }),[parent]);
 return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
