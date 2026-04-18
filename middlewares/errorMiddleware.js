const errorHandler = (err, req, res, next) => {
    // Si le statut est déjà défini, on le garde, sinon on met 500 (Erreur Serveur)
    const statusCode = res.statusCode ? res.statusCode : 500;

    res.status(statusCode).json({
        message: err.message,
        // La stack trace n'est affichée qu'en mode développement, pas en production !
        stack: process.env.NODE_ENV === 'production' ? null : err.stack,
    });
};

module.exports = { errorHandler };