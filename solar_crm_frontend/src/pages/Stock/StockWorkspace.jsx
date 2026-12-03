import {Box} from '@mui/material';
import FinanceWorkspace from '../Finance/FinanceWorkspace';

// Shared sizing also reaches portalled dialogs through the scoped MUI theme.
export default function StockWorkspace({children}) {return <FinanceWorkspace><Box className="stock-workspace" sx={{minWidth:0,
 '& > .MuiBox-root':{minHeight:'auto',px:0,pb:2},
 '& .MuiCard-root':{boxShadow:'none',transition:'none','&:hover':{transform:'none',boxShadow:'none'}},
 '& .MuiTypography-h4':{fontSize:'1.35rem',fontWeight:800},
 '& .MuiTypography-h5':{fontSize:'1.1rem'},
 '& .MuiTableHead-root':{bgcolor:'#F8FAFC'},
 '& .MuiTableCell-head':{color:'#475569',backgroundColor:'#F8FAFC'},
 '& .MuiTableHead-root .MuiCheckbox-root':{color:'#64748B'},
 '& .MuiButton-root':{fontSize:'0.78rem',minHeight:36,borderWidth:1,borderStyle:'solid',boxShadow:'none'},
 '& .MuiIconButton-root':{border:'1px solid #CBD5E1'},
 '& .MuiTableContainer-root':{maxWidth:'100%',overflowX:'auto'},
 '& .MuiTypography-root':{fontVariantNumeric:'tabular-nums'},
}}>{children}</Box></FinanceWorkspace>}
