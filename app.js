const express = require ('express');
const app = express();
const session = require("express-session");
const path = require('path')
app.set("view engine", "ejs")

app.use(express.json());
app.use(express.urlencoded({extended: true}));
app.use(express.static(path.join(__dirname,'public')))
const connectDB = require("./config/db");
connectDB();
const User = require("./models/user");
const Product = require("./models/products");
const bcrypt = require("bcrypt");
app.use(session({
    secret: "campus_marketplace_secret",
    resave: false,
    saveUninitialized: false
}));
app.use(async (req, res, next) => {

    if (req.session.user) {

        res.locals.currentUser = await User.findById(
            req.session.user
        ).select("name email roll");

    } else {

        res.locals.currentUser = null;

    }

    next();

});

app.get("/", async (req, res) => {

    try {

        const recentProducts = await Product.find({
            status: { $ne: "Sold" }
        })
        .populate("seller", "name")
        .sort({ _id: -1 })
        .limit(5);

        res.render("index", {
            recentProducts
        });

    } catch (err) {

        console.log(err);
        res.status(500).send("Unable to load homepage");

    }

});

app.get("/product/:id", isLoggedIn, async (req, res) => {

    try {

        const product = await Product.findById(req.params.id)
            .populate("seller", "name roll hostel phone");

        if (!product) {
            return res.status(404).send("Product not found");
        }

        res.render("product", {
            product
        });

    } catch (err) {

        console.log(err);
        res.status(500).send("Unable to load product");

    }

});

app.get("/login", function(req,res){
    res.render("login");
})
app.get("/register", function(req,res){
    res.render("register");
})


app.get("/marketplace", isLoggedIn, async (req, res) => {

    try {

        const search = req.query.search || "";
        const category = req.query.category || "";

        let filter = {
            status: { $ne: "Sold" }
        };

        // Search by product title
        if (search) {
            filter.title = {
                $regex: search,
                $options: "i"
            };
        }

        // Filter by category
        if (category) {
            filter.category = category;
        }

        const products = await Product.find(filter)
            .populate("seller", "name roll")
            .sort({ _id: -1 });

        res.render("marketplace", {
            products,
            search,
            category
        });

    } catch (err) {

        console.log(err);
        res.status(500).send("Unable to load marketplace");

    }

});

app.get("/add-product", isLoggedIn, (req, res) => {
    res.render("addproduct");
});

app.get("/dashboard", isLoggedIn, async (req, res) => {

    const user = await User.findById(req.session.user);

    res.render("dashboard", { user });

});

app.get("/my-listings", isLoggedIn, async (req, res) => {

    try {

        const products = await Product.find({
            seller: req.session.user
        }).sort({ _id: -1 });

        res.render("myListings", {
            products: products
        });

    } catch (err) {

        console.log(err);
        res.status(500).send("Unable to load your listings");

    }

});

app.post("/mark-sold/:id", isLoggedIn, async (req, res) => {

    await Product.findOneAndUpdate(
        {
            _id: req.params.id,
            seller: req.session.user
        },
        {
            status: "Sold"
        }
    );

    res.redirect("/my-listings");

});

app.post("/delete-product/:id", isLoggedIn, async (req, res) => {

    await Product.findOneAndDelete({
        _id: req.params.id,
        seller: req.session.user
    });

    res.redirect("/my-listings");

});
// Open Edit Listing Page
app.get("/edit-product/:id", isLoggedIn, async (req, res) => {
    const product = await Product.findOne({
        _id: req.params.id,
        seller: req.session.user
    });

    if (!product) {
        return res.redirect("/my-listings");
    }

    res.render("editproduct", {
        product: product
    });
});


// Update Product
app.post("/edit-product/:id", isLoggedIn, async (req, res) => {
    await Product.findOneAndUpdate(
        {
            _id: req.params.id,
            seller: req.session.user
        },
        {
            title: req.body.title,
            description: req.body.description,
            price: req.body.price,
            category: req.body.category,
            condition: req.body.condition
        }
    );

    res.redirect("/my-listings");
});

app.post("/register", async (req, res) => {

    const { name, email, roll, hostel, phone, password, confirmPassword } = req.body;

    if (password !== confirmPassword) {
        return res.send("Passwords do not match");
    }

    const existingUser = await User.findOne({
        $or: [
            { email: email },
            { roll: roll }
        ]
    });

    if (existingUser) {
        return res.send("Email or Roll Number already registered");
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
        name,
        email,
        roll,
        hostel,
        phone,
        password: hashedPassword
    });

    await newUser.save();

    res.render("login", { message: "Registration successful! Please log in." })
});


app.post("/login", async (req, res) => {

    const { email, password } = req.body;

    const user = await User.findOne({ email: email });

    if (!user) {
        return res.send("User not found");
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
        return res.send("Incorrect password");
    }

    req.session.regenerate((err) => {
    if (err) return res.send("Session error");

    req.session.user = user._id;

    req.session.save((err) => {
        if (err) return res.send("Session error");

        res.redirect("/dashboard");
    });
});

});
app.post("/add-product", isLoggedIn, async (req, res) => {

    const { title, description, price, category, condition } = req.body;

    const newProduct = new Product({
        title,
        description,
        price,
        category,
        condition,
        seller: req.session.user
    });

    await newProduct.save();
     try {

        const products = await Product.find({
            seller: req.session.user
        }).sort({ _id: -1 });

        res.render("myListings", {
            products: products
        });

    } catch (err) {

        console.log(err);
        res.status(500).send("Unable to load your listings");

    }
});
function isLoggedIn(req, res, next) {

    if (req.session.user) {
        return next();
    }

    res.redirect("/login");
}
app.get("/logout", (req, res) => {

    req.session.destroy((err) => {

        if (err) {
            return res.send("Logout failed");
        }

        res.clearCookie("connect.sid");
        res.redirect("/");

    });

});
app.get("/profile", isLoggedIn, async (req, res) => {
    const user = await User.findById(req.session.user);

    res.render("profile", {
        user: user
    });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`CampusKart running on port ${PORT}`);
});