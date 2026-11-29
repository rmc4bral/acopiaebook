export default function BookCover({ book, className = '', style }) {
  return (
    <div className={`cover ${className}`} style={style}>
      {book.cover_url ? (
        <img src={book.cover_url} alt={`Portada de ${book.title}`} loading="lazy" />
      ) : (
        <div className="cover-fallback">
          <b>{book.title}</b>
          <small>{book.author}</small>
        </div>
      )}
    </div>
  )
}
