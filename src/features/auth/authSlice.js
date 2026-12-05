import { createSlice } from "@reduxjs/toolkit";
import { loginUser, signupUser, verifyOtp, getMe } from "./authThunk";
import api from "../../api/axios";
import { clearCsrfToken, setCsrfToken } from "../../api/csrfHelper";

const saveUserToLocalStorage = (user) => {
  if (user) {
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
    if (fullName) localStorage.setItem("Full name", fullName);
    if (user.email) localStorage.setItem("Email", user.email);
    if (user.phoneNumber) localStorage.setItem("Mobile Number", user.phoneNumber);
    if (user.location) localStorage.setItem("Location", user.location);
  }
};

const clearUserFromLocalStorage = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("Full name");
  localStorage.removeItem("Email");
  localStorage.removeItem("Mobile Number");
  localStorage.removeItem("Location");
};

const authSlice = createSlice({
  name: "auth",
  initialState: {
    user: null,
    isAuthenticated: false,
    loading: false,
    error: null,
    isInitialized: false,
  },
  reducers: {
    logout(state) {
      state.user = null;
      state.isAuthenticated = false;
      clearUserFromLocalStorage();
      api
        .post("/auth/logout")
        .catch(console.error)
        .finally(() => clearCsrfToken());
    },
    updateDiamonds(state, action) {
      if (state.user) state.user.diamonds = action.payload;
    },
    updateUser(state, action) {
      if (state.user) {
        state.user = { ...state.user, ...action.payload };
        saveUserToLocalStorage(state.user);
      }
    },
    updateSecurityState(state, action) {
      if (state.user) {
        state.user = {
          ...state.user,
          security: {
            ...(state.user.security || {}),
            ...(action.payload || {}),
          },
        };
      }
    },
    clearAuthError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        const { user, csrfToken } = action.payload || {};
        if (csrfToken) setCsrfToken(csrfToken);
        if (user) {
          state.user = user;
          state.isAuthenticated = true;
          state.isInitialized = true;
          saveUserToLocalStorage(user);
        }
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(signupUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.loading = false;
        const { user, csrfToken } = action.payload || {};
        if (csrfToken) setCsrfToken(csrfToken);
        if (user) {
          state.user = user;
          state.isAuthenticated = true;
          state.isInitialized = true;
          saveUserToLocalStorage(user);
        }
      })
      .addCase(signupUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(verifyOtp.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(verifyOtp.fulfilled, (state, action) => {
        state.loading = false;
        const { user, csrfToken } = action.payload || {};
        if (csrfToken) setCsrfToken(csrfToken);
        if (user) {
          state.user = user;
          state.isAuthenticated = true;
          state.isInitialized = true;
          saveUserToLocalStorage(user);
        }
      })
      .addCase(verifyOtp.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(getMe.pending, (state) => {
        state.loading = true;
      })
      .addCase(getMe.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
        state.isAuthenticated = Boolean(action.payload);
        state.isInitialized = true;
        saveUserToLocalStorage(action.payload);
      })
      .addCase(getMe.rejected, (state) => {
        state.loading = false;
        state.user = null;
        state.isAuthenticated = false;
        state.isInitialized = true;
        clearUserFromLocalStorage();
      });
  },
});

export const {
  logout,
  updateDiamonds,
  updateUser,
  updateSecurityState,
  clearAuthError,
} = authSlice.actions;
export default authSlice.reducer;
