import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { loginUser, registerUser, fetchMe } from "@/services/authService";
import { tokenStore } from "@/services/api";

const USER_KEY = "agrihub.user";

const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY)) || null;
  } catch {
    return null;
  }
};

const persist = (user) => {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
};

/**
 * Login.
 *
 * The old flow wrote localStorage by hand in the Login component and never
 * dispatched anything, so Redux state and storage disagreed until a hard
 * reload — and `ProtectedRoute` read the stale store.
 */
export const login = createAsyncThunk("auth/login", async (credentials, { rejectWithValue }) => {
  try {
    const { data } = await loginUser(credentials);
    tokenStore.set(data.token);
    persist(data.user);
    return data;
  } catch (err) {
    return rejectWithValue(err.friendlyMessage || "Login failed");
  }
});

export const register = createAsyncThunk("auth/register", async (payload, { rejectWithValue }) => {
  try {
    const { data } = await registerUser(payload);
    tokenStore.set(data.token);
    persist(data.user);
    return data;
  } catch (err) {
    return rejectWithValue(err.friendlyMessage || "Registration failed");
  }
});

/** Refresh the cached user (verification status changes after admin review). */
export const refreshUser = createAsyncThunk("auth/refresh", async (_, { rejectWithValue }) => {
  try {
    const { data } = await fetchMe();
    persist(data.user);
    return data.user;
  } catch (err) {
    return rejectWithValue(err.friendlyMessage);
  }
});

const initialState = {
  user: readStoredUser(),
  token: tokenStore.get(),
  status: "idle",
  error: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setUser: (state, action) => {
      state.user = action.payload;
      persist(action.payload);
    },
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.status = "idle";
      state.error = null;
      tokenStore.clear();
      persist(null);
    },
    clearAuthError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    const pending = (state) => {
      state.status = "loading";
      state.error = null;
    };
    const rejected = (state, action) => {
      state.status = "error";
      state.error = action.payload;
    };

    builder
      .addCase(login.pending, pending)
      .addCase(login.rejected, rejected)
      .addCase(login.fulfilled, (state, action) => {
        state.status = "authenticated";
        state.user = action.payload.user;
        state.token = action.payload.token;
      })
      .addCase(register.pending, pending)
      .addCase(register.rejected, rejected)
      .addCase(register.fulfilled, (state, action) => {
        state.status = "authenticated";
        state.user = action.payload.user;
        state.token = action.payload.token;
      })
      .addCase(refreshUser.fulfilled, (state, action) => {
        state.user = action.payload;
      })
      .addCase(refreshUser.rejected, (state) => {
        // Token is no longer valid — drop the session rather than loop.
        state.user = null;
        state.token = null;
        tokenStore.clear();
        persist(null);
      });
  },
});

export const { setUser, logout, clearAuthError } = authSlice.actions;

export const selectUser = (state) => state.auth.user;
export const selectToken = (state) => state.auth.token;
export const selectIsAuthenticated = (state) => Boolean(state.auth.token && state.auth.user);
export const selectIsVerified = (state) => Boolean(state.auth.user?.isVerified);

export default authSlice.reducer;
