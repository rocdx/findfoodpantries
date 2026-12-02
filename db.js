const mongoose = require('mongoose');

let connection = null;

// Connects once and reuses the same connection for later calls.
const connectDB = () => {
    if (!connection) {
        console.log("attempting to connect to the database");
        connection = mongoose.connect(process.env.DATABASE_URL)
            .then((result) => {
                console.log("database successfully connected");
                return result;
            })
            .catch((error) => {
                connection = null; // try again on the next request
                throw error;
            });
    }
    return connection;
};

module.exports = connectDB;
