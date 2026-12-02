const express = require("express");
const router = express.Router();
var ObjectID = require("mongodb").ObjectId;
const UserInquiry = require("../../models/UserInquiry")
const FoodPantry = require("../../models/FoodPantry")
const User = require("../../models/User")
const Busboy = require('busboy');

const nodemailer = require("nodemailer")
require('dotenv').config();
const axios = require("axios")

const { put } = require('@vercel/blob');

// Uploads an image to Vercel Blob storage, then saves the pantry with its image URL.
const saveImageAndPantry = async (res, fileData, originalName, contentType, pantryDetails) => {
  const safeName = (originalName || 'image.png').replace(/[^\w.-]/g, '_');
  const blob = await put(`pantries/${Date.now()}-${safeName}`, fileData, {
    access: 'public',
    contentType: contentType || 'application/octet-stream',
  });
  pantryDetails.imageURL = blob.url;

  const newPantry = new FoodPantry(pantryDetails);
  await newPantry.save();

  return res.status(200).json({
    message: 'Image uploaded and pantry created successfully',
    pantry: newPantry,
  });
};

router.post('/upload/image', async (req, res) => {
  if (req.is('application/json')) {
    // JSON body with a base64-encoded file
    const { file, fileName, fileType, ...pantryDetails } = req.body;
    if (!file) {
      return res.status(400).json({ error: 'File is required' });
    }
    try {
      await saveImageAndPantry(res, Buffer.from(file, 'base64'), fileName, fileType, pantryDetails);
    } catch (error) {
      console.error('Error uploading image or creating pantry:', error);
      res.status(500).json({ error: 'Error uploading the image or creating the pantry' });
    }
  } else if (req.is('multipart/form-data')) {
    // Regular form upload (what the website sends)
    const busboy = Busboy({ headers: req.headers });
    const pantryDetails = {};
    let filePromise = null;

    busboy.on('field', (fieldname, value) => {
      pantryDetails[fieldname] = value;
    });

    busboy.on('file', (fieldname, file, info) => {
      const chunks = [];
      filePromise = new Promise((resolve, reject) => {
        file.on('data', (data) => chunks.push(data));
        file.on('end', () => resolve({ data: Buffer.concat(chunks), name: info.filename, type: info.mimeType }));
        file.on('error', reject);
      });
    });

    busboy.on('finish', async () => {
      if (!filePromise) {
        return res.status(400).json({ error: 'File is required' });
      }
      try {
        const uploaded = await filePromise;
        await saveImageAndPantry(res, uploaded.data, uploaded.name, uploaded.type, pantryDetails);
      } catch (error) {
        console.error('Error uploading image or creating pantry:', error);
        res.status(500).json({ error: 'Error uploading the image or creating the pantry' });
      }
    });

    busboy.on('error', (error) => {
      console.error('Error reading upload:', error);
      res.status(400).json({ error: 'Could not read the uploaded file' });
    });

    req.pipe(busboy);
  } else {
    res.status(415).json({ error: 'Unsupported content type' });
  }
});



  
router.get("/:email", async (req, res) => {
    try {
        const existingUser = await User.findOne({authEmail: req.params.email})
        if (existingUser) {
            return res.status(200).json(existingUser)
        } else {
            console.log("no user exists we shoul return this back")
            return res.status(200).json({message: "no such user exists"})
        }
    } catch (error) {
        console.log(error);
        return res.status(400).json({message: "Server error"});
    }
})

router.post("/create/user", async (req, res) => {
    try {
        const authEmail = req.body.authEmail
        console.log("authEmail: ", authEmail);
        const existingUser = await User.findOne({authEmail: authEmail})
        console.log("creating new user: ");
        console.log(existingUser);
        if (existingUser) {
            return res.status(400).json({message: "user already exists"})
        }
        const newUser = new User(req.body);
        await newUser.save();
        return res.status(200).json(newUser);

    } catch (error) {
        console.log(error);
        return res.status(400).json({message: "Server error"});
    }
})

router.put("/update/user/profile/:authEmail", async (req, res) => {
    try {
        const authEmail = req.params.authEmail;
        const existingUser = await User.findOne({authEmail : authEmail});
    
        if (existingUser) {
            const updatedUserProfile = await User.findByIdAndUpdate(
                existingUser._id,
                req.body,
                {new: true}
            )
            if (!updatedUserProfile) {
                return res.status(404).json({message: "user update failed. Please try again"})
            }
            return res.status(200).json(updatedUserProfile);
        } else {
            return res.status(404).json({message: "User is not found. An update to user profile cannot be made."})
        }
    } catch (error) {
        console.log(error);
        return res.status(400).json({message: "Server error"});
    }
})

router.get("/fetch/pantries/:zipcode", async (req, res) => {
    try {
        const zipcode = parseInt(req.params.zipcode, 10);
        console.log(zipcode);
        const googleAPIUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${zipcode}&key=${process.env.GOOGLE_MAPS_API_KEY}`
        const countyResult = await axios.get(googleAPIUrl)
        if (countyResult.data.status !== "OK" || !countyResult.data.results.length) {
            // Don't log countyResult itself: it contains the request URL with the API key
            console.error("Google geocode failed:", countyResult.data.status, countyResult.data.error_message);
            return res.status(502).json({
                message: "Could not look up this ZIP code",
                googleStatus: countyResult.data.status,
                googleError: countyResult.data.error_message || null,
            });
        }
        const temp = countyResult.data.results
        const components = temp[0].address_components
        var foundCounty = ""
        for (var i = 0; i < components.length; i++) {
            var locationObject = components[i]
            if (locationObject.types.includes("administrative_area_level_2")) {
                foundCounty = locationObject.long_name
                break;
            }
        }
        console.log("County is " + foundCounty)
        //const foodPantryCounty = req.params.county
        const foodPantries = await FoodPantry.find({county: foundCounty})
        const sortedFoodPantries = foodPantries.sort((a, b) => {
            if (a.name === "Church of Southland Food Pantry") {
                return -1;
            }
            if (b.name === "Church of Southland Food Pantry") {
                return 1;
            }
            return 0;
        });
        // if (sortedFoodPantries.length === 0 || sortedFoodPantries === null || sortedFoodPantries === undefined) {
        //     return res.status(404).send({message: "food pantries by county not found "});
        // }
        return res.status(200).json(sortedFoodPantries)
    } catch (error) {
        console.log(error);
        return res.status(400).json({message: "Server error"});
    }
})

router.post("/create/food/bank", async (req, res) => {
    try {
        const existingAddress = req.body.address 
        const existingFoodPantry = await FoodPantry.findOne({address: existingAddress});
    
        if (existingFoodPantry) {
            return res.status(400).json({messaage: "Food pantry exists. Please try another one"})
        } else {
            const newFoodPantry = new FoodPantry(req.body);
            await newFoodPantry.save();
            return res.status(200).json(newFoodPantry);
        }
    } catch(error) {
        console.log(error);
        return res.status(400).json({message: "Server error"});
    }
})

router.post("/subscribe/foodbank", async (req, res) => {
    const {foodBankEmail, firstName, lastName, userEmail, userPhoneNumber, message } = req.body
    const timestamp = new Date()
    const timestampFormatted = timestamp.toUTCString()
    const newInquiry = new UserInquiry({
        foodBankEmail: foodBankEmail,
        firstName: firstName,
        lastName: lastName,
        userEmail: userEmail,
        userPhoneNumber: userPhoneNumber,
        message: message,
        timestamp: timestamp
    })

    try {
        await newInquiry.save()
        const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
                type: "OAuth2",
                user: process.env.GMAIL_USER,
                clientId: process.env.GMAIL_CLIENT_ID,
                clientSecret: process.env.GMAIL_CLIENT_SECRET,
                refreshToken: process.env.GMAIL_REFRESH_TOKEN
            }
        }) 
        const mailOptions = {
            from: process.env.GMAIL_USER,
            replyTo: userEmail,
            to: foodBankEmail,
            subject: `${firstName} ${lastName} has subscribed to your food bank`,
            html: `<strong>First Name:</strong> ${firstName}<br>` +
                  `<strong>Last Name:</strong> ${lastName}<br>` +
                  `<strong>Email:</strong> ${userEmail}<br>` +
                  `<strong>Phone Number:</strong> ${userPhoneNumber}<br>` +
                  `<strong>message:</strong> ${message}<br><br>` +
                  `<strong>Time Submitted:</strong> ${timestampFormatted}`
        };
        await transporter.sendMail(mailOptions)
        return res.status(200).send("You have successfully subscribed to this food bank")
    } catch(error) {
        console.log(error)
        return res.status(500).send("Subscription to food bank has failed")
    }
})

router.get('/fetch/cities/:zip', async (req, res) => {
    const zipCode = req.params.zip;
  
    if (!zipCode) {
      return res.status(400).json({ error: 'ZIP code is required' });
    }
  
    try {
      // Fetch data from Zippopotam.us API
      const response = await axios.get(`http://api.zippopotam.us/us/${zipCode}`);
  
      const places = response.data.places;
  
      if (!places || places.length === 0) {
        return res.status(404).json({ error: 'No cities found for this ZIP code' });
      }
  
      // Map the places to extract city names
      const cities = places.map((place) => place['place name']);
      console.log(cities)
      // Remove duplicates
      const uniqueCities = [...new Set(cities)];
  
      // Limit the results to 25 cities
      const limitedCities = uniqueCities.slice(0, 25);
  
      return res.status(200).json({ cities: limitedCities });
    } catch (error) {
      console.error('Error fetching cities:', error.message);
  
      if (error.response && error.response.status === 404) {
        return res.status(404).json({ error: 'Invalid ZIP code' });
      } else {
        return res.status(500).json({ error: 'Error fetching cities' });
      }
    }
  });



module.exports = router;