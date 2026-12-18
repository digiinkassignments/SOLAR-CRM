import {IconButton,Tooltip} from '@mui/material';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import {openSolopsAi} from './events';
export default function SolopsAiLauncher(){return <Tooltip title="SolOps AI"><IconButton aria-label="Open SolOps AI" onClick={openSolopsAi} sx={{color:'#C2410C',border:'1px solid #FED7AA',borderRadius:2,width:40,height:40,flexShrink:0}}><AutoAwesomeOutlined fontSize="small"/></IconButton></Tooltip>;}
