const mongoose=require('mongoose'); 
require('dotenv').config(); 
mongoose.connect(process.env.MONGO_URI)
.then(()=>mongoose.connection.db.collection('users').updateOne(
    { email: 'medalilt.freelance@gmail.com' }, 
    { $set: { image: 'https://lh3.googleusercontent.com/a/ACg8ocIS13Q9w44vPjB0Z5v0k7JqYQhXkYtPzK8L0H=s96-c' } }
))
.then(()=>process.exit())
.catch(err => { console.error(err); process.exit(1); });
