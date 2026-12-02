const axios = require('axios')
const CryptoJS = require('crypto-js')
// Base URL of the backend API, e.g. https://<backend>.vercel.app/api/v1/user
// Falls back to the local backend when running on your computer.
export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1/user'
let ASYMMETRIC_PUBLIC_KEY

export const decryptData = async (encryptedData) => {
  try {
    const response = await axios.post(
      `${API_URL}/auth/controller/decrypt`,
      {
        encryptedData: encryptedData,
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
        withCredentials: true,
      },
    )

    if (response.status === 200) {
      return response.data.decryptedData
    }
  } catch (error) {
    console.error('Error:', error)
  }
}


// Fetches food pantries near the signed-in user's ZIP code,
// or near the default ZIP code (Anaheim) when nobody is signed in.
export const getFoodBanksByLocation = async (session) => {
  const defaultZipcode = 92805;
  try {
    let zipcode = defaultZipcode;
    if (session) {
      const userResponse = await axios.get(`${API_URL}/${session.user.email}`, {
        withCredentials: true,
      });
      zipcode = userResponse.data.zipcode || defaultZipcode;
    }
    const foodBankResponse = await axios.get(`${API_URL}/fetch/pantries/${zipcode}`);
    return foodBankResponse.data
  } catch (error) {
    console.log("Food bank by location error: ", error);
    throw error
  }
}

export function getGlobalAsymmetricPublicKey() {
  // If the key is null or undefined, reset it to the default value.
  if (!ASYMMETRIC_PUBLIC_KEY) {
    ASYMMETRIC_PUBLIC_KEY =
      '3e5b9a66a52c91b14a4e2a73613d7b14f7e1987c124e5f76a5c03e942b3c0118'
  }

  return ASYMMETRIC_PUBLIC_KEY
}


export const withTimeout = async (timeout, promise) => {
  return new Promise(async (resolve, reject) => {
    // Set up timeout
    const timer = setTimeout(() => {
      reject(new Error('API Timeout'))
    }, timeout)

    try {
      const response = await promise
      clearTimeout(timer)
      resolve(response)
    } catch (error) {
      clearTimeout(timer)
      reject(error)
    }
  })
}

// Function to fetch cities by ZIP code
export const fetchCitiesByZipCode = async (zipCode) => {
  try {
    const response = await axios.get(`${API_URL}/fetch/cities/${zipCode}`);
    return response.data;
  } catch (error) {
    console.error('Error fetching cities by ZIP code:', error);
    throw error;
  }
};

// Function to upload image and create pantry
export const uploadImageAndCreatePantry = async (formData) => {
  try {
    const response = await axios.post(`${API_URL}/upload/image`, formData);
    return response.data;
  } catch (error) {
    console.error('Error uploading image or creating pantry:', error);
    throw error;
  }
};


export const decryptDocumentData = (data) => {
  try {
    const secretKey = getGlobalAsymmetricPublicKey()
    const decryptedData = CryptoJS.AES.decrypt(data, secretKey).toString(
      CryptoJS.enc.Utf8,
    )
    return JSON.parse(decryptedData)
  } catch (error) {
    console.log(error)
  }
}
