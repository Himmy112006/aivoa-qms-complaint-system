import { configureStore, createSlice } from '@reduxjs/toolkit'

const complaintSlice = createSlice({
  name: 'complaint',
  initialState: {
    formData: {
      complainant_name: '',
      product_name: '',
      product_strength: '',
      batch_number: '',
      mfg_date: '',
      exp_date: '',
      affected_quantity: '',
      description: ''
    },
    riskData: null,
    savedComplaints: [],
    isLoading: false,
    saveStatus: ''
  },
  reducers: {
    updateFormField: (state, action) => {
      const { name, value } = action.payload
      state.formData[name] = value
    },
    setExtractedData: (state, action) => {
      state.formData = { ...state.formData, ...action.payload }
    },
    setRiskData: (state, action) => {
      state.riskData = action.payload
    },
    setSavedComplaints: (state, action) => {
      state.savedComplaints = action.payload
    },
    setIsLoading: (state, action) => {
      state.isLoading = action.payload
    },
    setSaveStatus: (state, action) => {
      state.saveStatus = action.payload
    }
  }
})

export const {
  updateFormField,
  setExtractedData,
  setRiskData,
  setSavedComplaints,
  setIsLoading,
  setSaveStatus
} = complaintSlice.actions

export const store = configureStore({
  reducer: {
    complaint: complaintSlice.reducer
  }
})