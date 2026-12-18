import {useEffect} from 'react';
import {Box,Button,Typography} from '@mui/material';
import {openSolopsAi} from './events';
export default function SolopsAiPage(){useEffect(()=>{openSolopsAi();},[]);return <Box sx={{p:3}}><Typography variant="h5" fontWeight={800}>SolOps AI</Typography><Typography sx={{my:2}}>Your company assistant is available from the sparkle icon on every workspace. Continue conversations, review actions and access your archived simulations in the panel.</Typography><Button variant="contained" onClick={openSolopsAi}>Open SolOps AI</Button></Box>;}
