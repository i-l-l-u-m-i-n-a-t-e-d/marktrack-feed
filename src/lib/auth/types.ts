/** Safe to send to the browser: no email. */
export interface PublicAuthor {
  id: string;
  username: string;
  name: string;
}

export interface CurrentUser extends PublicAuthor {
  createdAt: Date;
}
