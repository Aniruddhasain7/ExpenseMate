const User=require("../models/User")
const jwt=require("jsonwebtoken");
const generateToken=(id)=>{
    return jwt.sign({ id 
    }, process.env.JWT_SECRET, { expiresIn: "1h"});
}
exports.registerUser=async(req, res) => {
    const { fullName, email, password, profileImageUrl }=req.body || {};
    const cleanFullName = typeof fullName === "string" ? fullName.trim() : "";
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!cleanFullName || !cleanEmail || !password) {
        return res.status(400).json({message:"All fields are required"});
    }
    if (typeof password !== "string" || password.length < 6) {
        return res.status(400).json({message:"Password must be at least 6 characters"});
    }
    try {
        const existingUser=await User.findOne({email: cleanEmail});
        if (existingUser) {
            return res.status(400).json({message:"Email already in use"})
        }
        const user =await User.create({
            fullName: cleanFullName,
            email: cleanEmail,
            password,
            profileImageUrl,
        })
        res.status(201).json({
            id: user._id,
            user: {
                _id: user._id,
                fullName: user.fullName,
                email: user.email,
                profileImageUrl: user.profileImageUrl,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
            token: generateToken(user._id),
        })
    } catch (err) {
        res
            .status(500)
            .json({message: "Error registering user", error: err.message});
    }
};

exports.loginUser=async(req, res) => {
    const {email, password}=req.body || {};
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!cleanEmail || !password) {
        return res.status(400).json({message: "All fields are required"});
    }
    try{
        const user=await User.findOne({email: cleanEmail});
        if (!user || !(await user.comparePassword(password))) {
            return res.status(400).json({message: "Invalid credentials"});
        }
        res.status(200).json({
            id: user._id,
            user: {
                _id: user._id,
                fullName: user.fullName,
                email: user.email,
                profileImageUrl: user.profileImageUrl,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
            token: generateToken(user._id),
        }); 
    } catch (err){
        res
            .status(500)
            .json({message:"Error logging in user", error: err.message});
    }
};

exports.getUserInfo=async(req, res) => {
    try{
        const user=await User.findById(req.user.id).select("-password");
        if(!user) {
            return res.status(404).json({message:"User not found"});
        }
        res.status(200).json(user);
    } catch (err) {
        res
            .status(500)
            .json({message:"Error fetching user info", error: err.message});
    }
};