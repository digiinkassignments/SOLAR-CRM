import LoginSessions from "../Sessions/LoginSessions";
import { uiColors } from '../../theme/tokens';
import React, { useState, useEffect } from "react";
import {
  Box,
  Typography,
  Grid,
  TextField,
  Button,
  Avatar,
  CircularProgress,
  Snackbar,
  Alert,
  Divider,
  Chip,
  IconButton,
  InputAdornment,
  Paper,
  Fade,
  Slide,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Slider,
  Tooltip,
} from "@mui/material";

// Icons
import PhotoCameraOutlinedIcon from "@mui/icons-material/PhotoCameraOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import LockResetOutlinedIcon from "@mui/icons-material/LockResetOutlined";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import PersonOutlineOutlinedIcon from "@mui/icons-material/PersonOutlineOutlined";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import PersonAddAltOutlinedIcon from "@mui/icons-material/PersonAddAltOutlined";
import LoginOutlinedIcon from "@mui/icons-material/LoginOutlined";
import UpdateOutlinedIcon from "@mui/icons-material/UpdateOutlined";
import CheckCircleOutlineOutlinedIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import ErrorOutlineOutlinedIcon from "@mui/icons-material/ErrorOutlineOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import CloseIcon from "@mui/icons-material/Close";
import MailOutlineOutlinedIcon from "@mui/icons-material/MailOutlineOutlined";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import ZoomInOutlinedIcon from "@mui/icons-material/ZoomInOutlined";
import ZoomOutOutlinedIcon from "@mui/icons-material/ZoomOutOutlined";
import CropIcon from "@mui/icons-material/Crop";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

// Import Profile Services safely
import * as profileService from "../../services/profileService";

const { getProfile, updateProfile, changePassword, uploadProfilePhoto } = profileService;

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace("/api", "") ||
  "";

const COLORS = {
  primary: uiColors.primary,
  primaryDark: uiColors.primaryDark,
  bg: "#F5F7FA",
  card: "#FFFFFF",
  border: "#E5E7EB",
  hover: "#F8FAFC",
  success: "#16A34A",
  danger: "#DC2626",
  warning: "#D97706",
  info: "#0284C7",
  textPrimary: "#111827",
  textSecondary: "#374151",
};

const SlideTransition = (props) => <Slide {...props} direction="left" />;

const fieldSx = (readOnly) => ({
  "& .MuiOutlinedInput-root": {
    borderRadius: "8px",
    backgroundColor: readOnly ? "#F8FAFC" : "#FFFFFF",
    minHeight: "44px",
    fontSize: "0.85rem",
    "& fieldset": { borderColor: COLORS.border },
    "&:hover fieldset": { borderColor: readOnly ? COLORS.border : "#94A3B8" },
    "&.Mui-focused fieldset": { borderColor: COLORS.primary, borderWidth: "1.5px" },
  },
  "& .MuiInputLabel-root": { fontSize: "0.8rem", top: "0px" },
  "& .MuiInputLabel-root.Mui-focused": { color: COLORS.primary },
});

const cardSx = {
  p: { xs: 2, md: 2.5 },
  borderRadius: "14px",
  border: `1px solid ${COLORS.border}`,
  backgroundColor: COLORS.card,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
  transition: "all 0.2s ease",
  "&:hover": {
    boxShadow: "0 6px 18px rgba(15, 23, 42, 0.06)",
  },
};

const sectionTitleSx = {
  fontWeight: 700,
  color: "#111827",
  fontSize: "1rem",
  letterSpacing: "-0.2px",
};

const primaryButtonSx = {
  height: 38,
  borderRadius: "8px",
  textTransform: "none",
  fontWeight: 600,
  fontSize: "0.825rem",
  px: 2,
  backgroundColor: COLORS.primary,
  boxShadow: "none",
  whiteSpace: "nowrap",
  transition: "all 0.2s ease",
  "&:hover": { backgroundColor: COLORS.primaryDark, boxShadow: "0 4px 12px rgba(0,91,172,0.2)" },
};

const outlinedButtonSx = {
  height: 38,
  borderRadius: "8px",
  textTransform: "none",
  fontWeight: 600,
  fontSize: "0.825rem",
  px: 2,
  borderColor: COLORS.border,
  color: COLORS.textSecondary,
  whiteSpace: "nowrap",
  transition: "all 0.2s ease",
  "&:hover": { borderColor: "#94A3B8", backgroundColor: COLORS.hover },
};

const formatDate = (dateString) => {
  if (!dateString) return "N/A";
  const date = new Date(dateString);
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};


const getInitials = (name) => {
  if (!name || typeof name !== "string") return "TS";
  const parts = name.trim().split(" ");
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

const Profile = ({ embedded = false }) => {
  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState(null);

  const [isEditing, setIsEditing] = useState(false);
  const [basicInfoForm, setBasicInfoForm] = useState({
    full_name: "",
    username: "",
    email: "",
    phone: "",
  });
  const [basicInfoErrors, setBasicInfoErrors] = useState({});
  const [savingInfo, setSavingInfo] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [removingPhoto, setRemovingPhoto] = useState(false);

  // Picture Viewer & Cropper States
  const [viewPhotoOpen, setViewPhotoOpen] = useState(false);
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [rawImageSrc, setRawImageSrc] = useState(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });

  const showNotification = (message, severity = "success") => {
    setSnackbar({ open: true, message, severity });
  };

  const handleSnackbarClose = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const updateLocalStorageUser = (updated) => {
    try {
      const storedUser = JSON.parse(localStorage.getItem("user") || "{}");
      const newUser = {
        ...storedUser,
        full_name: updated.full_name ?? storedUser.full_name,
        username: updated.username ?? storedUser.username,
        email: updated.email ?? storedUser.email,
        phone: updated.phone ?? storedUser.phone,
        profile_image: updated.profile_image !== undefined ? updated.profile_image : null,
      };
      localStorage.setItem("user", JSON.stringify(newUser));
      window.dispatchEvent(new Event("storage"));
    } catch (e) {
      console.error("Failed to sync localStorage user object", e);
    }
  };

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const res = await getProfile();
      const data = res?.data?.data || res?.data || res;
      setProfileData(data);

      setBasicInfoForm({
        full_name: data.full_name || "",
        username: data.username || "",
        email: data.email || "",
        phone: data.phone || "",
      });

      updateLocalStorageUser(data);
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to load profile details.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const isAccountActive = () => {
    if (!profileData) return false;
    const st = profileData.status;
    return st === 1 || st === "1" || st === true || st?.toString().toLowerCase() === "active";
  };

  // Fixed Strict Image URL Resolver (Handles null/empty cases for Instant Removal)
  const getImageUrl = (imgPath) => {
    if (photoPreview) return photoPreview;
    if (!imgPath || imgPath === "null" || imgPath === "undefined" || imgPath.trim() === "") return null;

    if (imgPath.startsWith("http")) {
      const cacheKey = profileData?.updated_at
        ? `?v=${new Date(profileData.updated_at).getTime()}`
        : `?v=${Date.now()}`;
      return `${imgPath}${cacheKey}`;
    }

    let cleanPath = imgPath.startsWith("/") ? imgPath.slice(1) : imgPath;

    if (!cleanPath.startsWith("uploads/profiles/")) {
      if (cleanPath.startsWith("uploads/")) {
        cleanPath = cleanPath.replace("uploads/", "uploads/profiles/");
      } else {
        cleanPath = `uploads/profiles/${cleanPath}`;
      }
    }

    const cacheKey = profileData?.updated_at
      ? `?v=${new Date(profileData.updated_at).getTime()}`
      : `?v=${Date.now()}`;

    return `${API_BASE_URL}/${cleanPath}${cacheKey}`;
  };

  // When file is selected, open interactive Crop Dialog
  const handlePhotoSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.match(/^image\/(jpeg|png|jpg|webp)$/)) {
      showNotification("Please upload a valid image (JPG, JPEG, PNG, WEBP).", "warning");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showNotification("Image size must be under 5MB.", "warning");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setRawImageSrc(reader.result);
      setZoomLevel(1);
      setPanOffset({ x: 0, y: 0 });
      setCropDialogOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Perform canvas circular crop and upload
  const handleApplyCropAndUpload = async () => {
    if (!rawImageSrc) return;

    try {
      setPhotoUploading(true);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = rawImageSrc;

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const outputSize = 400; // High quality 400x400 square for avatar
      const canvas = document.createElement("canvas");
      canvas.width = outputSize;
      canvas.height = outputSize;
      const ctx = canvas.getContext("2d");

      // Clear transparent
      ctx.clearRect(0, 0, outputSize, outputSize);

      // Compute display dimensions matching the 260px preview container
      const previewSize = 260;
      const scaleFactor = outputSize / previewSize;

      const baseScale = Math.max(previewSize / img.naturalWidth, previewSize / img.naturalHeight);
      const drawWidth = img.naturalWidth * baseScale * zoomLevel * scaleFactor;
      const drawHeight = img.naturalHeight * baseScale * zoomLevel * scaleFactor;

      const drawX = (outputSize - drawWidth) / 2 + (panOffset.x * scaleFactor);
      const drawY = (outputSize - drawHeight) / 2 + (panOffset.y * scaleFactor);

      ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

      // Convert canvas to WebP/JPEG Blob
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.92)
      );

      if (!blob) throw new Error("Could not crop image");

      const croppedFile = new File([blob], "profile_avatar.jpg", { type: "image/jpeg" });
      const previewUrl = URL.createObjectURL(croppedFile);
      setPhotoPreview(previewUrl);

      const formData = new FormData();
      formData.append("profile_image", croppedFile);

      setCropDialogOpen(false);

      const res = await uploadProfilePhoto(formData);
      const updatedData = res?.data?.data || res?.data || {};

      showNotification("Profile photo cropped & updated successfully!", "success");
      setPhotoPreview(null);

      if (updatedData.profile_image) {
        updateLocalStorageUser({ profile_image: updatedData.profile_image });
      }
      await fetchProfile();
    } catch (err) {
      console.error(err);
      showNotification(
        err.response?.data?.message || "Failed to crop & upload photo.",
        "error"
      );
      setPhotoPreview(null);
    } finally {
      setPhotoUploading(false);
    }
  };

  // Instant Front-end Photo Removal with Local State Override
  const handleRemovePhoto = async () => {
    try {
      setRemovingPhoto(true);

      if (typeof profileService.removeProfilePhoto === "function") {
        await profileService.removeProfilePhoto();
      } else {
        await updateProfile({
          id: profileData.id,
          full_name: profileData.full_name,
          username: profileData.username,
          email: profileData.email,
          phone: profileData.phone,
          profile_image: null,
        });
      }

      // Immediately clear image state locally
      setPhotoPreview(null);
      setProfileData((prev) => ({
        ...prev,
        profile_image: null,
      }));

      updateLocalStorageUser({ profile_image: null });
      showNotification("Profile photo removed successfully!", "success");
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to remove photo.",
        "error"
      );
    } finally {
      setRemovingPhoto(false);
    }
  };

  const validateBasicInfo = () => {
    const errors = {};
    if (!basicInfoForm.full_name.trim()) errors.full_name = "Full Name is required";
    if (!basicInfoForm.username.trim()) errors.username = "Username is required";

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!basicInfoForm.email.trim()) {
      errors.email = "Email is required";
    } else if (!emailRegex.test(basicInfoForm.email)) {
      errors.email = "Enter a valid email address";
    }

    if (!basicInfoForm.phone.trim()) {
      errors.phone = "Phone number is required";
    }

    setBasicInfoErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveBasicInfo = async () => {
    if (!validateBasicInfo()) return;

    try {
      setSavingInfo(true);
      const res = await updateProfile({
        id: profileData.id,
        full_name: basicInfoForm.full_name,
        username: basicInfoForm.username,
        email: basicInfoForm.email,
        phone: basicInfoForm.phone,
      });

      const updated = res?.data?.data || res?.data || basicInfoForm;
      updateLocalStorageUser(updated);

      showNotification("Profile details saved successfully!", "success");
      setIsEditing(false);
      await fetchProfile();
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to update profile.",
        "error"
      );
    } finally {
      setSavingInfo(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setBasicInfoErrors({});
    if (profileData) {
      setBasicInfoForm({
        full_name: profileData.full_name || "",
        username: profileData.username || "",
        email: profileData.email || "",
        phone: profileData.phone || "",
      });
    }
  };

  const validatePassword = () => {
    const errors = {};
    const pass = passwordForm.new_password;

    if (!passwordForm.current_password) {
      errors.current_password = "Current password is required";
    }

    const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#^()_+\-=\[\]{}|;:'",.<>\/]).{8,}$/;

    if (!pass) {
      errors.new_password = "New password is required";
    } else if (!strongRegex.test(pass)) {
      errors.new_password = "Must contain 8+ chars, uppercase, lowercase, number & special char";
    }

    if (!passwordForm.confirm_password) {
      errors.confirm_password = "Confirm password is required";
    } else if (passwordForm.new_password !== passwordForm.confirm_password) {
      errors.confirm_password = "Passwords do not match";
    }

    setPasswordErrors(errors);
    return Object.keys(errors).length === 0;
  };

const handleUpdatePassword = async () => {
    if (!validatePassword()) return;

    try {
      setUpdatingPassword(true);
      // Backend safe payload - current_password, old_password & confirm_password sabhi bhejo
      await changePassword({
        current_password: passwordForm.current_password,
        old_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
        confirm_password: passwordForm.confirm_password,
      });

      showNotification("Password updated successfully!", "success");
      setPasswordForm({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
      setPasswordErrors({});
    } catch (err) {
      showNotification(
        err.response?.data?.message || "Failed to update password.",
        "error"
      );
    } finally {
      setUpdatingPassword(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2, justifyContent: "center", alignItems: "center", minHeight: "70vh" }}>
        <CircularProgress sx={{ color: COLORS.primary }} size={38} thickness={4} />
      </Box>
    );
  }

  const currentPhotoUrl = getImageUrl(profileData?.profile_image);
  const hasPhoto = Boolean(currentPhotoUrl);
  const activeStatus = isAccountActive();

  return (
    <Box sx={{ width: "100%", backgroundColor: embedded ? "transparent" : COLORS.bg, minHeight: embedded ? "auto" : "100vh", p: embedded ? 0 : { xs: 1.5, sm: 2, md: 2.5 } }}>
      <Box sx={{ width: "100%" }}>

        <Paper variant="outlined" sx={{...cardSx,p:{xs:2.5,md:3},mb:2.5,borderColor:'#CBD5E1'}}>
          <Box sx={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:2.5,flexWrap:'wrap'}}>
            <Box sx={{display:'flex',alignItems:'center',gap:2,minWidth:0}}>
              <Avatar src={currentPhotoUrl||undefined} sx={{width:{xs:64,sm:80},height:{xs:64,sm:80},bgcolor:uiColors.primarySoft,color:COLORS.primary,fontSize:'1.7rem',fontWeight:800,border:'1px solid #FED7AA'}}>{getInitials(profileData?.full_name)}</Avatar>
              <Box sx={{minWidth:0}}><Typography variant="overline" sx={{color:'#64748B',fontWeight:700,fontSize:'.68rem',letterSpacing:1}}>MY ACCOUNT</Typography>
                <Typography component="h2" sx={{fontSize:{xs:'1.2rem',sm:'1.5rem'},fontWeight:800,lineHeight:1.4,overflowWrap:'anywhere'}}>{profileData?.full_name||'My profile'}</Typography>
                <Box sx={{display:'flex',gap:.75,flexWrap:'wrap',mt:1}}><Chip size="small" label={profileData?.role_name||'Team member'} sx={{bgcolor:'#EFF6FF',color:'#1D4ED8',fontWeight:700}}/><Chip size="small" label={activeStatus?'Active':'Inactive'} sx={{bgcolor:activeStatus?'#ECFDF5':'#FEF2F2',color:activeStatus?'#047857':'#B91C1C',fontWeight:700}}/></Box>
              </Box>
            </Box>
            <Box sx={{display:'flex',gap:1,flexWrap:'wrap'}}>
              <Button component="label" variant="contained" startIcon={<PhotoCameraOutlinedIcon/>} disabled={photoUploading} sx={primaryButtonSx}>{photoUploading?'Uploading...':'Upload Photo'}<input aria-label="Choose profile photo" type="file" hidden accept="image/jpeg,image/png,image/jpg,image/webp" onChange={handlePhotoSelect}/></Button>
              <Button variant="outlined" startIcon={<VisibilityOutlinedIcon/>} onClick={()=>setViewPhotoOpen(true)} disabled={!hasPhoto}>View Picture</Button>
              <Button variant="outlined" color="error" startIcon={<DeleteOutlineOutlinedIcon/>} onClick={handleRemovePhoto} disabled={!hasPhoto||removingPhoto||photoUploading}>Remove</Button>
            </Box>
          </Box>
          {photoUploading&&<LinearProgress sx={{mt:2}}/>}
          <Typography variant="caption" sx={{display:'block',mt:2,color:'#64748B'}}>Profile photo: JPG, PNG or WEBP. Your account details stay linked to your CRM role.</Typography>
        </Paper>
        <Box sx={{display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr)',lg:'minmax(0,1.3fr) minmax(0,1fr)'},gap:2.5,alignItems:'start'}}>
          <Paper variant="outlined" sx={{...cardSx,borderColor:'#CBD5E1'}}>
            <Box sx={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:1.5,flexWrap:'wrap',mb:2.5}}>
              <Box sx={{display:'flex',alignItems:'center',gap:1.25}}><Box sx={{p:1,display:'flex',bgcolor:'#EFF6FF',color:'#2563EB',borderRadius:2}}><PersonOutlineOutlinedIcon/></Box><Box><Typography sx={sectionTitleSx}>Basic Information</Typography><Typography variant="caption" color="text.secondary">Personal and contact details</Typography></Box></Box>
              {isEditing?<Box sx={{display:'flex',gap:1}}><Button startIcon={<CancelOutlinedIcon/>} disabled={savingInfo} onClick={handleCancelEdit}>Cancel</Button><Button variant="contained" startIcon={<SaveOutlinedIcon/>} disabled={savingInfo} onClick={handleSaveBasicInfo}>{savingInfo?'Saving...':'Save'}</Button></Box>:<Button startIcon={<EditOutlinedIcon/>} onClick={()=>setIsEditing(true)}>Edit</Button>}
            </Box>
            <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(2,minmax(0,1fr))'},gap:2.5}}>
              {[['full_name','Full Name',<PersonOutlineOutlinedIcon/>],['username','Username',<PersonOutlineOutlinedIcon/>],['email','Email Address',<MailOutlineOutlinedIcon/>],['phone','Phone Number',<PhoneOutlinedIcon/>]].map(([key,label,icon],i)=>isEditing?<TextField key={key} fullWidth label={label} value={basicInfoForm[key]} onChange={e=>setBasicInfoForm({...basicInfoForm,[key]:e.target.value})} error={Boolean(basicInfoErrors[key])} helperText={basicInfoErrors[key]} sx={fieldSx(false)}/>:<Box key={key} sx={{display:'flex',gap:1.25,py:1.25,borderBottom:'1px solid #EEF2F6',minWidth:0}}><Box sx={{color:['#2563EB','#7C3AED','#0891B2','#059669'][i],display:'flex',pt:.2,'& svg':{fontSize:19}}}>{icon}</Box><Box sx={{minWidth:0}}><Typography sx={{fontSize:'.78rem',fontWeight:750,color:'#475569'}}>{label}</Typography><Typography sx={{fontSize:'.875rem',mt:.5,overflowWrap:'anywhere'}}>{profileData?.[key]||'Not recorded'}</Typography></Box></Box>)}
            </Box>
          </Paper>
          <Paper variant="outlined" sx={{...cardSx,borderColor:'#CBD5E1'}}>
            <Box sx={{display:'flex',alignItems:'center',gap:1.25,mb:2.5}}><Box sx={{p:1,bgcolor:'#F5F3FF',color:'#7C3AED',borderRadius:2,display:'flex'}}><SecurityOutlinedIcon/></Box><Box><Typography sx={sectionTitleSx}>Security & Password</Typography><Typography variant="caption" color="text.secondary">Update your account password</Typography></Box></Box>
            <Box sx={{display:'flex',flexDirection:'column',gap:2}}>
              {[
                ['current_password','Current Password',showCurrentPassword,()=>setShowCurrentPassword(v=>!v)],
                ['new_password','New Password',showNewPassword,()=>setShowNewPassword(v=>!v)],
                ['confirm_password','Confirm Password',showConfirmPassword,()=>setShowConfirmPassword(v=>!v)]
              ].map(([key,label,show,toggle])=><TextField key={key} fullWidth label={label} type={show?'text':'password'} autoComplete={key==='current_password'?'current-password':'new-password'} value={passwordForm[key]} onChange={e=>setPasswordForm({...passwordForm,[key]:e.target.value})} error={Boolean(passwordErrors[key])} helperText={passwordErrors[key]} sx={fieldSx(false)} slotProps={{input:{endAdornment:<InputAdornment position="end"><IconButton aria-label={`${show?'Hide':'Show'} ${label.toLowerCase()}`} onClick={toggle} edge="end">{show?<VisibilityOff fontSize="small"/>:<Visibility fontSize="small"/>}</IconButton></InputAdornment>}}}/>)}
              <Typography variant="caption" color="text.secondary">Use at least 8 characters with uppercase, lowercase, a number and a special character.</Typography>
              <Button variant="contained" startIcon={<LockResetOutlinedIcon/>} onClick={handleUpdatePassword} disabled={updatingPassword} sx={{alignSelf:'flex-start'}}>{updatingPassword?'Updating...':'Update Password'}</Button>
            </Box>
          </Paper>
        </Box>
        <Paper variant="outlined" sx={{...cardSx,mt:2.5,borderColor:'#CBD5E1'}}>
          <Box sx={{display:'flex',gap:1,alignItems:'center',mb:2}}><HistoryOutlinedIcon sx={{color:'#D97706'}}/><Typography sx={sectionTitleSx}>Account Activity</Typography></Box>
          <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',md:'repeat(3,minmax(0,1fr))'},gap:2}}>{[['Account Created',profileData?.created_at,'#2563EB'],['Last Profile Update',profileData?.updated_at,'#D97706'],['Last Login Session',profileData?.last_login,'#059669']].map(([label,date,color])=><Box key={label} sx={{p:2,bgcolor:'#F8FAFC',border:'1px solid #E2E8F0',borderLeft:`3px solid ${color}`,borderRadius:2}}><Typography sx={{fontSize:'.78rem',fontWeight:750,color:'#475569'}}>{label}</Typography><Typography sx={{fontSize:'.84rem',mt:.75}}>{formatDate(date)}</Typography></Box>)}</Box>
        </Paper>
        {/* CROP PICTURE DIALOG */}
        <Dialog
          open={cropDialogOpen}
          onClose={() => !photoUploading && setCropDialogOpen(false)}
          maxWidth="xs"
          fullWidth
          PaperProps={{
            sx: {
              borderRadius: "16px",
              p: 1,
              boxShadow: "0 20px 40px rgba(15, 23, 42, 0.2)",
            },
          }}
        >
          <DialogTitle sx={{ fontWeight: 800, fontSize: "1.05rem", color: COLORS.textPrimary, pb: 1, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <CropIcon sx={{ color: COLORS.primary, fontSize: "1.2rem" }} />
              Crop Profile Photo
            </Box>
            <IconButton size="small" onClick={() => setCropDialogOpen(false)} disabled={photoUploading}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>

          <DialogContent sx={{ pt: 1, pb: 2, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <Typography variant="caption" sx={{ color: "#111827", mb: 2, textAlign: "center", display: "block" }}>
              Drag to reposition or adjust zoom to fit nicely in the circular profile avatar.
            </Typography>

            {/* Circular Crop Frame with Dragging */}
            <Box
              onMouseDown={(e) => {
                setIsDragging(true);
                setDragStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
              }}
              onMouseMove={(e) => {
                if (!isDragging) return;
                setPanOffset({
                  x: e.clientX - dragStart.x,
                  y: e.clientY - dragStart.y,
                });
              }}
              onMouseUp={() => setIsDragging(false)}
              onMouseLeave={() => setIsDragging(false)}
              sx={{
                width: 260,
                height: 260,
                borderRadius: "50%",
                overflow: "hidden",
                position: "relative",
                border: "4px solid #0F172A",
                boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.65), 0 8px 24px rgba(0,0,0,0.3)",
                cursor: isDragging ? "grabbing" : "grab",
                backgroundColor: "#0F172A",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                userSelect: "none",
              }}
            >
              {rawImageSrc && (
                <Box
                  component="img"
                  src={rawImageSrc}
                  alt="Crop preview"
                  draggable={false}
                  sx={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
                    transition: isDragging ? "none" : "transform 0.1s ease",
                    pointerEvents: "none",
                  }}
                />
              )}
            </Box>

            {/* Zoom Slider Controls */}
            <Box sx={{ width: "100%", mt: 3, px: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.5 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: "#111827" }}>
                  Zoom Level
                </Typography>
                <Typography variant="caption" sx={{ fontWeight: 600, color: "#111827" }}>
                  {Math.round(zoomLevel * 100)}%
                </Typography>
              </Box>

              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <ZoomOutOutlinedIcon sx={{ color: "#94A3B8", fontSize: "1.2rem" }} />
                <Slider
                  value={zoomLevel}
                  min={1}
                  max={3}
                  step={0.05}
                  onChange={(e, val) => setZoomLevel(val)}
                  sx={{
                    color: COLORS.primary,
                    "& .MuiSlider-thumb": { width: 16, height: 16 },
                  }}
                />
                <ZoomInOutlinedIcon sx={{ color: "#94A3B8", fontSize: "1.2rem" }} />
              </Box>
            </Box>
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
            <Button
              onClick={() => setCropDialogOpen(false)}
              disabled={photoUploading}
              sx={{ ...outlinedButtonSx, height: 36 }}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={handleApplyCropAndUpload}
              disabled={photoUploading}
              startIcon={photoUploading ? <CircularProgress size={14} sx={{ color: "#FFF" }} /> : <CropIcon sx={{ fontSize: "1rem" }} />}
              sx={{ ...primaryButtonSx, height: 36, px: 3 }}
            >
              {photoUploading ? "Saving Photo..." : "Crop & Save"}
            </Button>
          </DialogActions>
        </Dialog>

        {/* FULL PICTURE VIEWER DIALOG */}
        <Dialog
          open={viewPhotoOpen}
          onClose={() => setViewPhotoOpen(false)}
          maxWidth="sm"
          fullWidth
          PaperProps={{
            sx: {
              borderRadius: "16px",
              p: 1,
              backgroundColor: "#0F172A",
              color: "#FFFFFF",
              boxShadow: "0 25px 50px rgba(0,0,0,0.5)",
            },
          }}
        >
          <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem", pb: 1, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <VisibilityOutlinedIcon sx={{ color: "#38BDF8", fontSize: "1.2rem" }} />
              Profile Photo Preview
            </Box>
            <IconButton size="small" onClick={() => setViewPhotoOpen(false)} sx={{ color: "#94A3B8", "&:hover": { color: "#FFFFFF" } }}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>

          <DialogContent sx={{ p: 2, display: "flex", justifyContent: "center", alignItems: "center", minHeight: 320 }}>
            {currentPhotoUrl ? (
              <Box
                component="img"
                src={currentPhotoUrl}
                alt={profileData?.full_name || "Profile Photo"}
                sx={{
                  maxWidth: "100%",
                  maxHeight: "65vh",
                  borderRadius: "12px",
                  objectFit: "contain",
                  boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              />
            ) : (
              <Avatar
                sx={{
                  width: 160,
                  height: 160,
                  fontSize: "3.5rem",
                  fontWeight: 700,
                  backgroundColor: "#1E293B",
                  color: "#FFFFFF",
                }}
              >
                {getInitials(profileData?.full_name)}
              </Avatar>
            )}
          </DialogContent>

          <DialogActions sx={{ px: 2, pb: 1.5, justifyContent: "space-between" }}>
            <Typography variant="caption" sx={{ color: "#94A3B8" }}>
              {profileData?.full_name} (@{profileData?.username})
            </Typography>
            <Button
              onClick={() => setViewPhotoOpen(false)}
              variant="outlined"
              sx={{
                borderRadius: "8px",
                borderColor: "rgba(255,255,255,0.2)",
                color: "#FFFFFF",
                textTransform: "none",
                fontWeight: 600,
                fontSize: "0.825rem",
                "&:hover": { borderColor: "#FFFFFF", backgroundColor: "rgba(255,255,255,0.05)" },
              }}
            >
              Close
            </Button>
          </DialogActions>
        </Dialog>

        {/* TOAST SYSTEM */}
        <Box sx={{mt:3}}><LoginSessions ownOnly embedded /></Box>

        <Snackbar
          open={snackbar.open}
          autoHideDuration={3500}
          onClose={handleSnackbarClose}
          anchorOrigin={{ vertical: "top", horizontal: "right" }}
          TransitionComponent={SlideTransition}
          sx={{ mt: 2 }}
        >
          <Alert
            onClose={handleSnackbarClose}
            severity={snackbar.severity}
            variant="filled"
            iconMapping={{
              success: <CheckCircleOutlineOutlinedIcon fontSize="inherit" />,
              error: <ErrorOutlineOutlinedIcon fontSize="inherit" />,
              warning: <WarningAmberOutlinedIcon fontSize="inherit" />,
              info: <InfoOutlinedIcon fontSize="inherit" />,
            }}
            action={
              <IconButton size="small" onClick={handleSnackbarClose} sx={{ color: "#FFFFFF" }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            }
            sx={{
              minWidth: 280,
              borderRadius: "8px",
              fontWeight: 600,
              alignItems: "center",
              boxShadow: "0 6px 20px rgba(15, 23, 42, 0.15)",
              backgroundColor:
                snackbar.severity === "success"
                  ? COLORS.success
                  : snackbar.severity === "error"
                  ? COLORS.danger
                  : snackbar.severity === "warning"
                  ? COLORS.warning
                  : COLORS.info,
              color: "#FFFFFF",
            }}
          >
            {snackbar.message}
          </Alert>
        </Snackbar>

      </Box>
    </Box>
  );
};

export default Profile;
