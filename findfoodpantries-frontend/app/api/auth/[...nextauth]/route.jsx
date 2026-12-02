import NextAuth from "next-auth/next";
import GoogleProvider from "next-auth/providers/google";
import axios from "axios";

// Base URL of the backend API, e.g. https://<backend>.vercel.app/api/v1/user
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1/user';

const handler = NextAuth({
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days in seconds
  },
  callbacks: {
    async signIn({ user }) {
      try {
        // Look up the user in our database
        const response = await axios.get(`${API_URL}/${user.email}`);

        if (response.status === 200 && response.data.message === "no such user exists") {
          // First sign-in: create the user
          const spaceIndex = user.name.indexOf(' ');
          const firstName = spaceIndex !== -1 ? user.name.substring(0, spaceIndex) : user.name;
          const lastName = spaceIndex !== -1 ? user.name.substring(spaceIndex + 1) : '';

          const userData = {
            firstName: firstName,
            lastName: lastName,
            authEmail: user.email,
            prefEmail: "",
            phoneNumber: "",
            zipcode: 92805,
          };

          const createResponse = await axios.post(`${API_URL}/create/user`, userData, {
            headers: {
              'Content-Type': 'application/json',
            },
          });

          if (createResponse.status === 200) {
            return true;
          }
          console.error("User creation failed:", createResponse.status);
          return '/?error=We encountered an error while creating your account. Please refresh the page or click the retry button to try again later';
        }

        if (response.status === 200) {
          return true; // existing user
        }

        throw new Error("Unexpected response from the backend");
      } catch (error) {
        console.log("Error encountered during sign-in:", error.message);
        return '/?error=An error occurred while checking user information. Please refresh the page or click the retry button to try again later';
      }
    },
    async redirect({ url, baseUrl }) {
      // Allow relative callback URLs like "/contact"
      if (url.startsWith('/')) return `${baseUrl}${url}`;
      return url.startsWith(baseUrl) ? url : baseUrl;
    },
  },
});

export { handler as GET, handler as POST };
