import { useMemo } from "react";
import { Box, GlobalStyles } from "@mui/material";
import { createTheme, ThemeProvider, useTheme } from "@mui/material/styles";

// Financing screens keep their existing palette; layout overrides stay scoped here.
export default function FinanceWorkspace({ children }) {
  const parent = useTheme();
  const theme = useMemo(() => createTheme(parent, {
    components: {
      MuiStack: { defaultProps: { useFlexGap: true } },
      MuiButton: { styleOverrides: {
        root: { border:"1px solid #CBD5E1",borderRadius:8,fontSize:"0.78rem",fontWeight:600,textTransform:"none",height: "auto", minHeight: 36, padding: "6px 12px", lineHeight: 1.5, whiteSpace: "normal", boxShadow: "none", "&:hover": { transform: "none" } },
        sizeSmall: { minHeight: 34, padding: "5px 10px" },
        containedPrimary:{borderColor:parent.palette.primary.main},
      } },
      MuiDialog: { styleOverrides: { paper: {
        backgroundColor:"#FFFFFF",backgroundImage:"none",margin:12,width:"calc(100% - 24px)",maxWidth:"1000px", "&.MuiDialog-paperWidthXs":{maxWidth:420}, "&.MuiDialog-paperWidthSm":{maxWidth:600}, "&.MuiDialog-paperWidthMd":{maxWidth:960},maxHeight:"calc(100dvh - 24px)",borderRadius:14,boxShadow:"0 16px 48px rgba(15,23,42,0.18)",
        "& form":{display:"flex",flexDirection:"column",minHeight:0,overflow:"hidden"},
        "& .MuiDialogContent-root":{overflowY:"auto",px:2.5,py:2,bgcolor:"#F8FAFC"},
        "& .MuiButton-root": { height: "auto", minHeight: 36, whiteSpace: "normal", lineHeight: 1.5, padding: "8px 16px" },
        "& .MuiDialogTitle-root": { gap: 12, overflowWrap: "anywhere" },
        "& .MuiGrid-root, & .MuiFormControl-root": { minWidth: 0 },
        "& .MuiDialogActions-root": { flexWrap: "wrap", gap: 8 },
      } } },
      MuiPaper:{styleOverrides:{outlined:{borderColor:'#E2E8F0',borderRadius:12,boxShadow:'none'}}},
      MuiIconButton:{styleOverrides:{root:{border:'1px solid #E2E8F0',borderRadius:8,padding:7}}},
      MuiOutlinedInput:{styleOverrides:{root:{borderRadius:8,fontSize:'0.82rem'},input:{padding:'10px 12px'}}},
      MuiInputLabel:{styleOverrides:{root:{fontSize:'0.8rem'}}},
      MuiDialogTitle:{styleOverrides:{root:{fontSize:'1rem',fontWeight:800,padding:'16px 20px',borderBottom:'1px solid #E2E8F0'}}},
      MuiDialogActions:{styleOverrides:{root:{padding:'14px 20px',borderTop:'1px solid #E2E8F0',backgroundColor:'white',flexShrink:0}}},
      MuiToggleButton:{styleOverrides:{root:{minHeight:34,padding:'6px 10px',fontSize:'0.75rem',textTransform:'none',gap:6,borderColor:'#CBD5E1'}}},
      MuiTableCell:{styleOverrides:{head:{fontSize:'0.69rem',fontWeight:800,color:'#64748B',backgroundColor:'#F8FAFC',whiteSpace:'nowrap'},body:{fontSize:'0.79rem',padding:'12px 14px',borderColor:'#EEF2F6'}}},
      MuiAlert: { styleOverrides: { root: { flexWrap: "wrap", gap: 8 }, message: { minWidth: 0, flex: "1 1 180px" }, action: { margin: 0, maxWidth: "100%" } } },
      MuiChip: { styleOverrides: { root: { maxWidth: "100%" } } },
    },
  }), [parent]);
  return <ThemeProvider theme={theme}>
    <GlobalStyles styles={{ "main:has(.finance-workspace)": { minWidth: 0, maxWidth: "100%" }, "body:has(.finance-workspace) .MuiAppBar-positionFixed": { top: 0 } }} />
    <Box className="finance-workspace" sx={{ width: "100%", minWidth: 0, maxWidth: 1600, mx: "auto",
      "& .MuiPaper-root, & .MuiGrid-root": { minWidth: 0 },
      "& .MuiStack-root": { flexWrap: "wrap", minWidth: 0, maxWidth: "100%" },
      "& .MuiTypography-root": { overflowWrap: "anywhere",fontVariantNumeric:"tabular-nums" },
      "& .MuiTypography-h5":{fontSize:"1.05rem",fontWeight:800},"& .MuiTypography-h6":{fontSize:"0.95rem",fontWeight:800},"& .MuiTypography-body2":{fontSize:"0.8rem"},"& .MuiTypography-caption":{fontSize:"0.72rem"},
      "& .MuiButton-root": { height: "auto", minHeight: 36, whiteSpace: "normal", lineHeight: 1.5, py: 0.75, maxWidth: "100%" },
      "& .MuiButton-startIcon, & .MuiButton-endIcon": { flexShrink: 0 },
      "& .MuiTableContainer-root": { maxWidth: "100%", overflowX: "auto" },
      "& .MuiTablePagination-toolbar": { flexWrap: "wrap", justifyContent: "flex-end", px: 0 },
      "& .MuiTab-root": { minHeight: 42, flexShrink: 0 },
      "@media (max-width: 900px)": { "& .MuiStack-root": { flexWrap: "wrap", maxWidth: "100%", minWidth: 0 }, "& .MuiStack-root > .MuiBox-root": { minWidth: 0 }, "& .MuiStack-root > .MuiChip-root": { flexShrink: 0 } },
      "@media (prefers-reduced-motion: reduce)": { "& *": { animation: "none !important", transition: "none !important" } },
    }}>{children}</Box>
  </ThemeProvider>;
}
