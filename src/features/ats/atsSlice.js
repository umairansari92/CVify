import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../api/axios";

const ATS_JOB_POLL_INTERVAL_MS = 2000;
const ATS_JOB_MAX_POLL_MS = 95000;

const delayWithSignal = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Analysis request was cancelled."));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("Analysis request was cancelled."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

const pollAtsJobIfAsync = async (response, signal) => {
  if (response.status !== 202 || !response.data?.async || !response.data?.jobId) {
    return response.data;
  }

  const jobId = response.data.jobId;
  const deadline = Date.now() + ATS_JOB_MAX_POLL_MS;

  while (Date.now() < deadline) {
    await delayWithSignal(ATS_JOB_POLL_INTERVAL_MS, signal);
    const statusRes = await api.get(`/ats/jobs/${jobId}`, { signal });
    const job = statusRes.data;

    if (job?.status === "completed") {
      return job.result;
    }
    if (job?.status === "failed") {
      const err = new Error(job?.error?.message || "ATS analysis failed");
      err.response = {
        status: job?.error?.statusCode || 500,
        data: {
          message: job?.error?.message || "ATS analysis failed",
          code: job?.error?.code,
        },
      };
      throw err;
    }
  }

  throw new Error("ATS analysis timed out. Please try again in a moment.");
};

// Analyze Resume [V3]
export const analyzeResumeV3Async = createAsyncThunk(
  "ats/analyzeV3",
  async (formData, { rejectWithValue, signal }) => {
    try {
      const response = await api.post("/ats/analyze?async=true", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        signal,
      });
      return await pollAtsJobIfAsync(response, signal);
    } catch (err) {
      return rejectWithValue(
        err.response?.data?.message || err.message || "Analysis failed"
      );
    }
  }
);

// Analyze Platform Resume [V2]
export const analyzePlatformResumeAsync = createAsyncThunk(
  "ats/analyzePlatform",
  async (payload, { rejectWithValue, signal }) => {
    try {
      const response = await api.post(
        "/resume-intelligence/job-match?async=true",
        payload,
        { signal }
      );
      return await pollAtsJobIfAsync(response, signal);
    } catch (err) {
      return rejectWithValue(
        err.response?.data?.message || err.message || "Platform analysis failed"
      );
    }
  }
);

// Fetch Latest Analysis [V3]
export const fetchLatestAnalysis = createAsyncThunk(
  "ats/fetchLatest",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get("/ats/history");
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || "History fetch failed");
    }
  }
);

const atsSlice = createSlice({
  name: "ats",
  initialState: {
    latestResult: null,
    history: [],
    loading: false,
    error: null,
  },
  reducers: {
    clearAtsResult: (state) => {
      state.latestResult = null;
    }
  },
  extraReducers: (builder) => {
    builder
      // Analyze Resume
      .addCase(analyzeResumeV3Async.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(analyzeResumeV3Async.fulfilled, (state, action) => {
        state.loading = false;
        // Store only the scan data, not the whole response
        state.latestResult = action.payload.scan || action.payload;
      })
      .addCase(analyzeResumeV3Async.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch History
      .addCase(fetchLatestAnalysis.fulfilled, (state, action) => {
        state.history = action.payload;
      })
      // Analyze Platform Resume
      .addCase(analyzePlatformResumeAsync.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(analyzePlatformResumeAsync.fulfilled, (state, action) => {
        state.loading = false;
        state.latestResult = action.payload.scan || action.payload; // Unified with upload logic
      })
      .addCase(analyzePlatformResumeAsync.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { clearAtsResult } = atsSlice.actions;
export default atsSlice.reducer;
