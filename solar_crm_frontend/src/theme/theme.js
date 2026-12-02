import { uiColors } from './tokens';
import { createTheme } from "@mui/material/styles";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: uiColors.primary, // Slate 900
      light: "#FFEDD5",
      dark: uiColors.primaryDark,
      contrastText: "#FFFFFF",
    },
    secondary: {
      main: uiColors.ink, // Solar Sun Amber Gold
      light: "#FBBF24",
      dark: "#D97706",
      contrastText: "#FFFFFF",
    },
    background: {
      default: uiColors.background, // Slate 50 Off-white
      paper: "#FFFFFF",
    },
    text: {
      primary: uiColors.ink, // Slate 800
      secondary: "#374151", // Slate 500
      disabled: "#94A3B8",
    },
    divider: "#E2E8F0",
    success: {
      main: "#16A34A",
      light: "#F0FDF4",
      dark: "#15803D",
    },
    warning: {
      main: "#D97706",
      light: "#FEF3C7",
      dark: "#B45309",
    },
    error: {
      main: "#DC2626",
      light: "#FEE2E2",
      dark: "#B91C1C",
    },
    info: {
      main: "#0284C7",
      light: "#E0F2FE",
      dark: "#0369A1",
    },
  },

  typography: {
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    h1: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 700, fontSize: "2rem" },
    h2: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 700, fontSize: "1.65rem" },
    h3: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 700, fontSize: "1.4rem" },
    h4: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 700, fontSize: "22px" }, // Page Titles (22px)
    h5: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 700, fontSize: "20px" },
    h6: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 600, fontSize: "16px" }, // Section Titles (16px)
    subtitle1: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 600, fontSize: "15px" }, // Section Subtitles (15px)
    subtitle2: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 600, fontSize: "12px", color: "#111827" }, // Labels (12px)
    body1: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 500, fontSize: "14px", lineHeight: 1.5 }, // Body/Inputs (14px)
    body2: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 500, fontSize: "13px", lineHeight: 1.4 },
    button: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", textTransform: "none", fontWeight: 600, fontSize: "14px" },
    caption: { fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontSize: "12px", color: "#374151" },
  },

  shape: {
    borderRadius: 8,
  },

  shadows: [
    "none",
    "0 1px 2px 0 rgba(15, 23, 42, 0.04)",
    "0 4px 6px -1px rgba(15, 23, 42, 0.05), 0 2px 4px -2px rgba(15, 23, 42, 0.03)",
    "0 10px 15px -3px rgba(15, 23, 42, 0.06), 0 4px 6px -4px rgba(15, 23, 42, 0.03)",
    "0 20px 25px -5px rgba(15, 23, 42, 0.08), 0 8px 10px -6px rgba(15, 23, 42, 0.03)",
    "0 4px 20px -2px rgba(15, 23, 42, 0.05), 0 2px 6px -1px rgba(15, 23, 42, 0.03)",
    ...Array(20).fill("0 4px 20px -2px rgba(15, 23, 42, 0.05)"),
  ],

  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          minHeight: 40,
          borderRadius: 12,
          textTransform: "none",
          fontWeight: 600,
          fontSize: "14px",
          boxShadow: "none",
          padding: "10px 20px",
          transition: "all 0.2s ease-in-out",
          "&:hover": {
            transform: "translateY(-1px)",
            boxShadow: "0 4px 12px rgba(15, 23, 42, 0.12)",
          },
        },
        containedPrimary: {
          background: "linear-gradient(135deg, #C2410C 0%, #EA580C 100%)",
          color: "#FFFFFF",
          "&:hover": {
            background: "linear-gradient(135deg, #9A3412 0%, #C2410C 100%)",
          },
        },
        containedSecondary: {
          background: "linear-gradient(135deg, #172554 0%, #1E3A8A 100%)",
          color: "#FFFFFF",
          "&:hover": {
            background: "linear-gradient(135deg, #1E3A8A 0%, #172554 100%)",
          },
        },
        outlinedPrimary: {
          borderColor: "#CBD5E1",
          color: "#111827",
          backgroundColor: "#FFFFFF",
          "&:hover": {
            borderColor: "#0F172A",
            backgroundColor: "#F1F5F9",
            color: "#0F172A",
          },
        },
      },
    },

    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          fontSize: "13px",
          fontWeight: 500,
          backgroundColor: "#FFFFFF",
          "&:not(.MuiInputBase-multiline)": {
            minHeight: 40,
          },
          "&.MuiInputBase-multiline": {
            height: "auto",
            minHeight: 100,
            padding: "12px 14px",
            alignItems: "flex-start",
          },
          "& fieldset": {
            borderColor: "#CBD5E1",
          },
          "&:hover fieldset": {
            borderColor: "#94A3B8",
          },
          "&.Mui-focused": {
            boxShadow: "0 0 0 3px rgba(234, 88, 12, 0.12)",
          },
          "&.Mui-focused fieldset": {
            borderColor: "#EA580C",
            borderWidth: "1.5px",
          },
        },
        input: {
          padding: "10px 14px",
          "&.MuiInputBase-inputMultiline": {
            padding: 0,
            lineHeight: 1.6,
          },
        },
      },
    },

    MuiInputLabel: {
      styleOverrides: {
        root: {
          fontSize: "12px",
          fontWeight: 600,
          color: "#111827",
          "&.Mui-focused": {
            color: "#D97706",
          },
        },
        shrink: {
          backgroundColor: "#FFFFFF",
          padding: "0 6px",
          borderRadius: 3,
          zIndex: 5,
        },
      },
    },

    MuiTextField: {
      defaultProps: {
        slotProps: {
          inputLabel: {
            shrink: true,
          },
        },
        InputLabelProps: {
          shrink: true,
        },
      },
    },

    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          borderRadius: 12,
        },
        outlined: {
          borderColor: "#E2E8F0",
          boxShadow: "0 4px 20px -2px rgba(15, 23, 42, 0.05), 0 2px 6px -1px rgba(15, 23, 42, 0.03)",
        },
      },
    },

    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          border: "1px solid #E2E8F0",
          boxShadow: "0 4px 20px -2px rgba(15, 23, 42, 0.05), 0 2px 6px -1px rgba(15, 23, 42, 0.03)",
        },
      },
    },

    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          fontWeight: 700,
          fontSize: "11px",
        },
        sizeSmall: {
          height: 22,
          fontSize: "11px",
        },
      },
    },

    MuiTableHead: {
      styleOverrides: {
        root: {
          "& .MuiTableCell-head": {
            backgroundColor: uiColors.background,
            color: "#52617B",
            fontWeight: 700,
            fontSize: "11px",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            borderBottom: "none",
          },
        },
      },
    },

    MuiTableCell: {
      styleOverrides: {
        root: {
          padding: "14px 18px",
          borderColor: "#F1F5F9",
          fontSize: "13px",
        },
      },
    },

    MuiTableRow: {
      styleOverrides: {
        root: {
          "&:hover": {
            backgroundColor: "#F8FAFC",
          },
        },
      },
    },

    MuiPopover: {
      defaultProps: {
        disableAutoFocus: true,
        disableRestoreFocus: true,
      },
    },

    MuiSelect: {
      defaultProps: {
        MenuProps: {
          autoFocus: false,
          disableAutoFocusItem: true,
          disableAutoFocus: true,
          disableRestoreFocus: true,
          anchorOrigin: {
            vertical: "bottom",
            horizontal: "left",
          },
          transformOrigin: {
            vertical: "top",
            horizontal: "left",
          },
        },
      },
    },

    MuiMenu: {
      defaultProps: {
        autoFocus: false,
        disableAutoFocusItem: true,
        disableAutoFocus: true,
        disableRestoreFocus: true,
      },
    },

    MuiMenuItem: {
      styleOverrides: {
        root: {
          fontSize: "13px",
          fontWeight: 500,
          "&.Mui-focusVisible": {
            backgroundColor: "transparent",
          },
        },
      },
    },

    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 24,
          boxShadow: "0 20px 25px -5px rgba(15, 23, 42, 0.15)",
        },
      },
    },
  },
});

// Shared visual language for all role workspaces.
theme.components.MuiCssBaseline = { styleOverrides: {
  body: { backgroundColor: uiColors.background, color: uiColors.ink },
  '.MuiButton-containedPrimary:not(.Mui-disabled)': { background: '#C2410C !important', color: '#FFFFFF !important', boxShadow: '0 5px 14px rgba(194,65,12,0.14)' },
  '.MuiButton-containedPrimary:not(.Mui-disabled):hover': { background: '#9A3412 !important' },
  '.MuiTableHead-root .MuiTableCell-head': { background: '#F5F7FB !important', color: '#111827 !important', borderBottom: '1px solid #E9EDF5', fontSize: 11, fontWeight: 700 },
  '::selection': { background: '#FFEDD5', color: uiColors.primaryDark },
  '*:focus-visible': { outline: '2px solid #EA580C', outlineOffset: 3 },
  '@media (prefers-reduced-motion: reduce)': { '*, *::before, *::after': { animationDuration: '0.01ms !important', transitionDuration: '0.01ms !important' } },
} };
theme.components.MuiDialogTitle = { styleOverrides: { root: { padding: '24px', color: uiColors.ink, fontWeight: 800, borderBottom: '1px solid #E9EDF5' } } };
theme.components.MuiDialogActions = { styleOverrides: { root: { padding: '18px 24px', gap: 12, borderTop: '1px solid #E9EDF5', flexWrap: 'wrap' } } };
theme.components.MuiDialogContent = { styleOverrides: { root: { padding: '24px', '&.MuiDialogContent-root': { paddingTop: 24 } } } };
theme.components.MuiIconButton = { styleOverrides: { root: { borderRadius: 12 } } };
theme.components.MuiTab = { styleOverrides: { root: { textTransform: 'none', fontWeight: 700, minHeight: 46 } } };
theme.components.MuiTooltip = { styleOverrides: { tooltip: { backgroundColor: uiColors.ink, borderRadius: 8, fontSize: 12 } } };
theme.components.MuiStack = { defaultProps: { useFlexGap: true } };
theme.components.MuiButtonGroup = { styleOverrides: { root: { flexWrap: 'wrap', rowGap: 8 } } };
theme.components.MuiCardContent = { styleOverrides: { root: { padding: 20, '&:last-child': { paddingBottom: 20 } } } };
export default theme;
